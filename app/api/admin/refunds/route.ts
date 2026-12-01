import { NextResponse } from 'next/server'
import { checkAdminAccess } from '@/lib/admin/authorization'
import { allocateProportionally, amountInWords } from '@/lib/gst/money'
import { createAdminClient } from '@/lib/supabase/admin'
import type { Database, Json } from '@/types/database'
import { z } from 'zod'

const requestRefundSchema = z.object({
  order_id: z.string().uuid(),
  amount_paise: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  reason: z.string().trim().min(2).max(1000),
}).strict()

function istDate() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? ''
  return `${value('year')}-${value('month')}-${value('day')}`
}

function proportionalAmount(amount: number, part: number, total: number) {
  if (total <= 0) throw new RangeError('Credit note line has no original amount.')
  const numerator = BigInt(amount) * BigInt(part)
  const denominator = BigInt(total)
  return Number((numerator * BigInt(2) + denominator) / (denominator * BigInt(2)))
}

export async function GET(request: Request) {
  const access = await checkAdminAccess('staff')
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status })
  }

  const status = new URL(request.url).searchParams.get('status')
  if (status && !['requested', 'approved', 'refunded', 'rejected'].includes(status)) {
    return NextResponse.json({ error: 'Invalid refund status filter.' }, { status: 400 })
  }

  const supabaseAdmin = createAdminClient()
  let query = supabaseAdmin.from('refunds').select('*').order('created_at', { ascending: false })
  if (status) query = query.eq('status', status as Database['public']['Tables']['refunds']['Row']['status'])
  const { data: refunds, error } = await query
  if (error) {
    console.error('Admin refund list load failed:', error)
    return NextResponse.json({ error: 'Could not load refund requests.' }, { status: 500 })
  }

  const orderIds = [...new Set((refunds ?? []).map((refund) => refund.order_id))]
  const { data: orders, error: ordersError } = orderIds.length
    ? await supabaseAdmin.from('orders').select('id, order_number, customer_name, customer_email').in('id', orderIds)
    : { data: [], error: null }
  if (ordersError) {
    console.error('Refund order lookup failed:', ordersError)
    return NextResponse.json({ error: 'Could not load refund order details.' }, { status: 500 })
  }

  const creditIds = [...new Set((refunds ?? []).flatMap((refund) => refund.credit_note_id ? [refund.credit_note_id] : []))]
  const { data: creditNotes, error: creditError } = creditIds.length
    ? await supabaseAdmin.from('credit_notes').select('id, credit_note_number').in('id', creditIds)
    : { data: [], error: null }
  if (creditError) {
    console.error('Refund credit note lookup failed:', creditError)
    return NextResponse.json({ error: 'Could not load credit note details.' }, { status: 500 })
  }

  const orderById = new Map((orders ?? []).map((order) => [order.id, order]))
  const creditById = new Map((creditNotes ?? []).map((note) => [note.id, note]))
  return NextResponse.json({
    refunds: (refunds ?? []).map((refund) => ({
      ...refund,
      order: orderById.get(refund.order_id) ?? null,
      credit_note: refund.credit_note_id ? creditById.get(refund.credit_note_id) ?? null : null,
    })),
  })
}

export async function POST(request: Request) {
  const access = await checkAdminAccess('staff')
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 })
  }
  const parsed = requestRefundSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Provide a valid order, refund amount and reason.' }, { status: 400 })
  }

  const supabaseAdmin = createAdminClient()
  const { data: refundId, error } = await supabaseAdmin.rpc('request_order_refund', {
    p_order_id: parsed.data.order_id,
    p_amount_paise: parsed.data.amount_paise,
    p_reason: parsed.data.reason,
    p_requested_by: access.userId,
  })

  if (error) {
    if (error.message.includes('issued invoice') || error.message.includes('exceeds the remaining')) {
      return NextResponse.json({ error: error.message }, { status: 409 })
    }
    console.error('Refund request creation failed:', error)
    return NextResponse.json({ error: 'Could not create the refund request.' }, { status: 500 })
  }

  return NextResponse.json({ success: true, refund_id: refundId })
}

export async function PATCH(request: Request) {
  const access = await checkAdminAccess('staff')
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 })
  }
  const parsed = z.object({
    refund_id: z.string().uuid(),
    status: z.enum(['approved', 'refunded', 'rejected']),
  }).strict().safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: 'Invalid refund update.' }, { status: 400 })

  const supabaseAdmin = createAdminClient()
  const { data: refund, error: refundError } = await supabaseAdmin
    .from('refunds')
    .select('*')
    .eq('id', parsed.data.refund_id)
    .maybeSingle()
  if (refundError) {
    console.error('Refund lookup failed:', refundError)
    return NextResponse.json({ error: 'Could not load this refund request.' }, { status: 500 })
  }
  if (!refund) return NextResponse.json({ error: 'Refund request not found.' }, { status: 404 })

  if (parsed.data.status !== 'refunded') {
    if (!['requested', 'approved'].includes(refund.status)) {
      return NextResponse.json({ error: 'This refund request can no longer be changed.' }, { status: 409 })
    }
    const { data: updated, error: updateError } = await supabaseAdmin
      .from('refunds')
      .update({
        status: parsed.data.status,
        ...(parsed.data.status === 'approved' ? { approved_by: access.userId } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq('id', refund.id)
      .eq('status', refund.status)
      .select('id, status')
      .maybeSingle()
    if (updateError) {
      console.error('Refund status update failed:', updateError)
      return NextResponse.json({ error: 'Could not update this refund request.' }, { status: 500 })
    }
    if (!updated) return NextResponse.json({ error: 'This refund request changed. Refresh and try again.' }, { status: 409 })

    const { error: activityError } = await supabaseAdmin.from('admin_activity_log').insert({
      actor_id: access.userId,
      action: parsed.data.status,
      entity_type: 'refund',
      entity_id: refund.id,
      details: {
        from_status: refund.status,
        to_status: updated.status,
        order_id: refund.order_id,
      },
    })
    if (activityError) {
      console.error('Refund activity log insert failed:', activityError)
      return NextResponse.json({ error: 'Refund status changed, but the activity could not be recorded.' }, { status: 500 })
    }
    return NextResponse.json({ success: true, status: updated.status })
  }

  if (refund.status !== 'approved') {
    return NextResponse.json({ error: 'Approve the refund before marking it refunded.' }, { status: 409 })
  }

  const { data: invoice, error: invoiceError } = await supabaseAdmin
    .from('invoices')
    .select('*')
    .eq('order_id', refund.order_id)
    .maybeSingle()
  if (invoiceError) {
    console.error('Original invoice lookup for credit note failed:', invoiceError)
    return NextResponse.json({ error: 'Could not load the original invoice.' }, { status: 500 })
  }
  if (!invoice) {
    return NextResponse.json({ error: 'Issue the invoice before completing a refund so a credit note can be created.' }, { status: 409 })
  }

  const [{ data: originalLines, error: linesError }, { data: settings, error: settingsError }] = await Promise.all([
    supabaseAdmin.from('invoice_lines').select('*').eq('invoice_id', invoice.id).order('line_number'),
    supabaseAdmin.from('gst_settings').select('credit_note_prefix').eq('id', true).maybeSingle(),
  ])
  if (linesError) {
    console.error('Original invoice lines lookup for credit note failed:', linesError)
    return NextResponse.json({ error: 'Could not load the original invoice lines.' }, { status: 500 })
  }
  if (settingsError) {
    console.error('Credit note settings lookup failed:', settingsError)
    return NextResponse.json({ error: 'Could not load credit note settings.' }, { status: 500 })
  }
  if (!settings?.credit_note_prefix) {
    return NextResponse.json({ error: 'Set a credit note prefix in Business and GST settings first.' }, { status: 409 })
  }

  let creditLines: {
    line_number: number
    description: string
    hsn_code: string | null
    quantity: number
    taxable_value_paise: number
    gst_rate_bps: number
    cgst_paise: number
    sgst_paise: number
    igst_paise: number
    total_paise: number
  }[]
  try {
    const amounts = (originalLines ?? []).map((line) => line.total_paise)
    const allocations = allocateProportionally(refund.amount_paise, amounts)
    creditLines = []
    for (const [index, original] of (originalLines ?? []).entries()) {
      const lineTotal = allocations[index]
      if (lineTotal === 0) continue
      const taxable = proportionalAmount(lineTotal, original.taxable_value_paise, original.total_paise)
      const taxAmount = lineTotal - taxable
      const originalTax = original.cgst_paise + original.sgst_paise + original.igst_paise
      const igst = original.igst_paise > 0 ? taxAmount : 0
      const cgst = original.igst_paise > 0 || originalTax === 0
        ? 0
        : proportionalAmount(taxAmount, original.cgst_paise, originalTax)
      const sgst = taxAmount - cgst - igst
      creditLines.push({
        line_number: creditLines.length + 1,
        description: `Refund adjustment - ${original.description}`,
        hsn_code: original.hsn_code,
        quantity: 1,
        taxable_value_paise: taxable,
        gst_rate_bps: original.gst_rate_bps,
        cgst_paise: cgst,
        sgst_paise: sgst,
        igst_paise: igst,
        total_paise: lineTotal,
      })
    }
  } catch (allocationError) {
    return NextResponse.json(
      { error: allocationError instanceof Error ? allocationError.message : 'Could not calculate the credit note.' },
      { status: 409 }
    )
  }

  const sum = (values: number[]) => values.reduce((total, value) => total + BigInt(value), BigInt(0))
  const taxableValuePaise = Number(sum(creditLines.map((line) => line.taxable_value_paise)))
  const cgstPaise = Number(sum(creditLines.map((line) => line.cgst_paise)))
  const sgstPaise = Number(sum(creditLines.map((line) => line.sgst_paise)))
  const igstPaise = Number(sum(creditLines.map((line) => line.igst_paise)))
  const totalTaxPaise = cgstPaise + sgstPaise + igstPaise

  const data: Json = {
    seller_snapshot: invoice.seller_snapshot,
    buyer_snapshot: invoice.buyer_snapshot,
    taxable_value_paise: taxableValuePaise,
    cgst_paise: cgstPaise,
    sgst_paise: sgstPaise,
    igst_paise: igstPaise,
    total_tax_paise: totalTaxPaise,
    total_paise: refund.amount_paise,
    total_in_words: amountInWords(refund.amount_paise),
    lines: creditLines,
  }

  const { data: issued, error: issueError } = await supabaseAdmin.rpc('issue_gst_credit_note', {
    p_refund_id: refund.id,
    p_issue_date: istDate(),
    p_prefix: settings.credit_note_prefix,
    p_data: data,
    p_created_by: access.userId,
  })
  if (issueError) {
    if (
      issueError.message.includes('approved refunds') ||
      issueError.message.includes('exceed the original') ||
      issueError.message.includes('required before') ||
      issueError.message.includes('amount does not match')
    ) {
      return NextResponse.json({ error: issueError.message }, { status: 409 })
    }
    console.error('Credit note issuance failed:', issueError)
    return NextResponse.json({ error: 'Could not issue the credit note.' }, { status: 500 })
  }
  const creditNote = issued?.[0]
  if (!creditNote) {
    console.error('Credit note issuance returned no record.')
    return NextResponse.json({ error: 'Could not confirm credit note creation.' }, { status: 500 })
  }

  return NextResponse.json({
    success: true,
    status: 'refunded',
    credit_note_id: creditNote.issued_credit_note_id,
    credit_note_number: creditNote.credit_note_number,
  })
}
