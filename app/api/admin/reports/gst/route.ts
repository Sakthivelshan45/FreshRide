import { NextResponse } from 'next/server'
import { checkAdminAccess } from '@/lib/admin/authorization'
import { createAdminClient } from '@/lib/supabase/admin'
import type { Database, Json } from '@/types/database'

type Invoice = Pick<Database['public']['Tables']['invoices']['Row'], 'id' | 'issued_at' | 'buyer_snapshot'>
type CreditNote = Pick<Database['public']['Tables']['credit_notes']['Row'], 'id' | 'issued_at' | 'buyer_snapshot'>
type InvoiceLine = Pick<Database['public']['Tables']['invoice_lines']['Row'],
  'invoice_id' | 'hsn_code' | 'gst_rate_bps' | 'taxable_value_paise' | 'cgst_paise' | 'sgst_paise' | 'igst_paise' | 'total_paise'>
type CreditNoteLine = Pick<Database['public']['Tables']['credit_note_lines']['Row'],
  'credit_note_id' | 'hsn_code' | 'gst_rate_bps' | 'taxable_value_paise' | 'cgst_paise' | 'sgst_paise' | 'igst_paise' | 'total_paise'>

type Totals = {
  taxable_value_paise: number
  cgst_paise: number
  sgst_paise: number
  igst_paise: number
  total_tax_paise: number
  total_paise: number
}

type RateSummary = Totals & { rate_bps: number }
type HsnSummary = Totals & { hsn_code: string; rate_bps: number }

const emptyTotals = (): Totals => ({
  taxable_value_paise: 0,
  cgst_paise: 0,
  sgst_paise: 0,
  igst_paise: 0,
  total_tax_paise: 0,
  total_paise: 0,
})

function jsonText(value: Json, key: string) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return ''
  const field = value[key]
  return typeof field === 'string' ? field.trim() : ''
}

function add(target: Totals, line: {
  taxable_value_paise: number
  cgst_paise: number
  sgst_paise: number
  igst_paise: number
  total_paise: number
}, sign: 1 | -1) {
  target.taxable_value_paise += sign * line.taxable_value_paise
  target.cgst_paise += sign * line.cgst_paise
  target.sgst_paise += sign * line.sgst_paise
  target.igst_paise += sign * line.igst_paise
  target.total_tax_paise += sign * (line.cgst_paise + line.sgst_paise + line.igst_paise)
  target.total_paise += sign * line.total_paise
  if (Object.values(target).some((amount) => !Number.isSafeInteger(amount))) {
    throw new RangeError('GST report totals exceed the supported safe integer range.')
  }
}

function rupees(paise: number) {
  const sign = paise < 0 ? '-' : ''
  const absolute = Math.abs(paise)
  return `${sign}${Math.floor(absolute / 100)}.${String(absolute % 100).padStart(2, '0')}`
}

function csvCell(value: string | number) {
  const text = String(value)
  return `"${text.replace(/"/g, '""')}"`
}

function toCsv(month: string, rates: RateSummary[], hsns: HsnSummary[], b2b: Totals, b2c: Totals, invoiceCounts: { b2b: number; b2c: number }, creditNoteCounts: { b2b: number; b2c: number }) {
  const rows: (string | number)[][] = [
    ['GST summary for accountant', month],
    [],
    ['Summary by GST rate', 'GST rate (%)', 'Taxable value (INR)', 'CGST (INR)', 'SGST (INR)', 'IGST (INR)', 'Total tax (INR)', 'Total value (INR)'],
    ...rates.map((row) => [
      'Net of credit notes',
      (row.rate_bps / 100).toFixed(2),
      rupees(row.taxable_value_paise),
      rupees(row.cgst_paise),
      rupees(row.sgst_paise),
      rupees(row.igst_paise),
      rupees(row.total_tax_paise),
      rupees(row.total_paise),
    ]),
    [],
    ['HSN-wise summary', 'HSN code', 'GST rate (%)', 'Taxable value (INR)', 'CGST (INR)', 'SGST (INR)', 'IGST (INR)', 'Total tax (INR)', 'Total value (INR)'],
    ...hsns.map((row) => [
      'Net of credit notes',
      row.hsn_code,
      (row.rate_bps / 100).toFixed(2),
      rupees(row.taxable_value_paise),
      rupees(row.cgst_paise),
      rupees(row.sgst_paise),
      rupees(row.igst_paise),
      rupees(row.total_tax_paise),
      rupees(row.total_paise),
    ]),
    [],
    ['Customer type', 'Invoice count', 'Credit note count', 'Taxable value (INR)', 'CGST (INR)', 'SGST (INR)', 'IGST (INR)', 'Total tax (INR)', 'Total value (INR)'],
    ['B2B', invoiceCounts.b2b, creditNoteCounts.b2b, rupees(b2b.taxable_value_paise), rupees(b2b.cgst_paise), rupees(b2b.sgst_paise), rupees(b2b.igst_paise), rupees(b2b.total_tax_paise), rupees(b2b.total_paise)],
    ['B2C', invoiceCounts.b2c, creditNoteCounts.b2c, rupees(b2c.taxable_value_paise), rupees(b2c.cgst_paise), rupees(b2c.sgst_paise), rupees(b2c.igst_paise), rupees(b2c.total_tax_paise), rupees(b2c.total_paise)],
  ]
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n')
}

async function loadPaged<T>(
  loadPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>
) {
  const result: T[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await loadPage(from, from + 999)
    if (error) throw new Error(error.message)
    result.push(...(data ?? []))
    if (!data || data.length < 1000) return result
  }
}

export async function GET(request: Request) {
  const access = await checkAdminAccess('owner')
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status })
  }

  const url = new URL(request.url)
  const month = url.searchParams.get('month') ?? ''
  const match = /^(\d{4})-(\d{2})$/.exec(month)
  if (!match || Number(match[2]) < 1 || Number(match[2]) > 12) {
    return NextResponse.json({ error: 'Select a report month in YYYY-MM format.' }, { status: 400 })
  }
  const year = Number(match[1])
  const monthIndex = Number(match[2]) - 1
  const start = new Date(Date.UTC(year, monthIndex, 1)).toISOString()
  const end = new Date(Date.UTC(year, monthIndex + 1, 1)).toISOString()
  const supabaseAdmin = createAdminClient()

  try {
    const invoices = await loadPaged<Invoice>((from, to) => supabaseAdmin
      .from('invoices')
      .select('id, issued_at, buyer_snapshot')
      .gte('issued_at', start)
      .lt('issued_at', end)
      .range(from, to))
    const creditNotes = await loadPaged<CreditNote>((from, to) => supabaseAdmin
      .from('credit_notes')
      .select('id, issued_at, buyer_snapshot')
      .gte('issued_at', start)
      .lt('issued_at', end)
      .range(from, to))

    const invoiceIds = invoices.map((invoice) => invoice.id)
    const creditNoteIds = creditNotes.map((note) => note.id)
    const invoiceLines: InvoiceLine[] = []
    const creditNoteLines: CreditNoteLine[] = []
    for (let offset = 0; offset < invoiceIds.length; offset += 100) {
      const ids = invoiceIds.slice(offset, offset + 100)
      invoiceLines.push(...await loadPaged<InvoiceLine>((from, to) => supabaseAdmin
        .from('invoice_lines')
        .select('invoice_id, hsn_code, gst_rate_bps, taxable_value_paise, cgst_paise, sgst_paise, igst_paise, total_paise')
        .in('invoice_id', ids)
        .range(from, to)))
    }
    for (let offset = 0; offset < creditNoteIds.length; offset += 100) {
      const ids = creditNoteIds.slice(offset, offset + 100)
      creditNoteLines.push(...await loadPaged<CreditNoteLine>((from, to) => supabaseAdmin
        .from('credit_note_lines')
        .select('credit_note_id, hsn_code, gst_rate_bps, taxable_value_paise, cgst_paise, sgst_paise, igst_paise, total_paise')
        .in('credit_note_id', ids)
        .range(from, to)))
    }

    const rateMap = new Map<number, RateSummary>()
    const hsnMap = new Map<string, HsnSummary>()
    const b2b = emptyTotals()
    const b2c = emptyTotals()
    const invoiceLinesById = new Map<string, InvoiceLine[]>()
    const creditLinesById = new Map<string, CreditNoteLine[]>()
    for (const line of invoiceLines) {
      const group = invoiceLinesById.get(line.invoice_id) ?? []
      group.push(line)
      invoiceLinesById.set(line.invoice_id, group)
    }
    for (const line of creditNoteLines) {
      const group = creditLinesById.get(line.credit_note_id) ?? []
      group.push(line)
      creditLinesById.set(line.credit_note_id, group)
    }

    const record = (line: InvoiceLine | CreditNoteLine, sign: 1 | -1, totals: Totals) => {
      const rate = line.gst_rate_bps
      const rateRow = rateMap.get(rate) ?? { rate_bps: rate, ...emptyTotals() }
      add(rateRow, line, sign)
      rateMap.set(rate, rateRow)
      const hsn = line.hsn_code?.trim() || 'Not provided'
      const key = `${hsn}:${rate}`
      const hsnRow = hsnMap.get(key) ?? { hsn_code: hsn, rate_bps: rate, ...emptyTotals() }
      add(hsnRow, line, sign)
      hsnMap.set(key, hsnRow)
      add(totals, line, sign)
    }

    const invoiceCounts = { b2b: 0, b2c: 0 }
    const creditNoteCounts = { b2b: 0, b2c: 0 }
    for (const invoice of invoices) {
      const isB2b = Boolean(jsonText(invoice.buyer_snapshot, 'gstin'))
      const totals = isB2b ? b2b : b2c
      if (isB2b) invoiceCounts.b2b += 1
      else invoiceCounts.b2c += 1
      for (const line of invoiceLinesById.get(invoice.id) ?? []) record(line, 1, totals)
    }
    for (const note of creditNotes) {
      const isB2b = Boolean(jsonText(note.buyer_snapshot, 'gstin'))
      const totals = isB2b ? b2b : b2c
      if (isB2b) creditNoteCounts.b2b += 1
      else creditNoteCounts.b2c += 1
      for (const line of creditLinesById.get(note.id) ?? []) record(line, -1, totals)
    }

    const rates = [...rateMap.values()].sort((left, right) => left.rate_bps - right.rate_bps)
    const hsns = [...hsnMap.values()].sort((left, right) =>
      left.hsn_code.localeCompare(right.hsn_code) || left.rate_bps - right.rate_bps
    )
    if (url.searchParams.get('format') === 'csv') {
      return new Response(toCsv(month, rates, hsns, b2b, b2c, invoiceCounts, creditNoteCounts), {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="gst-summary-${month}.csv"`,
          'Cache-Control': 'no-store',
        },
      })
    }

    return NextResponse.json({
      month,
      rates,
      hsns,
      customers: {
        b2b: { ...b2b, invoice_count: invoiceCounts.b2b, credit_note_count: creditNoteCounts.b2b },
        b2c: { ...b2c, invoice_count: invoiceCounts.b2c, credit_note_count: creditNoteCounts.b2c },
      },
    })
  } catch (error) {
    console.error('GST reports load failed:', error)
    return NextResponse.json({ error: 'Could not load GST report data.' }, { status: 500 })
  }
}
