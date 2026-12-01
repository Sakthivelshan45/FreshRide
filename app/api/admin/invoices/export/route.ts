import { NextResponse } from 'next/server'
import { GET as getInvoices } from '@/app/api/admin/invoices/route'
import type { Database, Json } from '@/types/database'

function snapshotText(snapshot: Json, key: string) {
  if (typeof snapshot !== 'object' || snapshot === null || Array.isArray(snapshot)) return ''
  const value = snapshot[key]
  return typeof value === 'string' ? value : ''
}

function csvCell(value: string | number) {
  return `"${String(value).replace(/"/g, '""')}"`
}

export async function GET(request: Request) {
  const response = await getInvoices(request)
  if (!response.ok) return response
  const { invoices } = await response.json() as { invoices: Database['public']['Tables']['invoices']['Row'][] }
  const rows = [
    ['Invoice number', 'Invoice date', 'Order number', 'Customer', 'Business name', 'Buyer GSTIN', 'Taxable value (INR)', 'CGST (INR)', 'SGST (INR)', 'IGST (INR)', 'Total tax (INR)', 'Total (INR)', 'Status'],
    ...invoices.map((invoice) => [
      invoice.invoice_number,
      invoice.issued_at.slice(0, 10),
      snapshotText(invoice.buyer_snapshot, 'order_number'),
      snapshotText(invoice.buyer_snapshot, 'name'),
      snapshotText(invoice.buyer_snapshot, 'business_name'),
      snapshotText(invoice.buyer_snapshot, 'gstin'),
      (invoice.taxable_value_paise / 100).toFixed(2),
      (invoice.cgst_paise / 100).toFixed(2),
      (invoice.sgst_paise / 100).toFixed(2),
      (invoice.igst_paise / 100).toFixed(2),
      (invoice.total_tax_paise / 100).toFixed(2),
      (invoice.total_paise / 100).toFixed(2),
      'Issued',
    ]),
  ]
  const csv = rows.map((row) => row.map(csvCell).join(',')).join('\r\n')
  const month = new URL(request.url).searchParams.get('month') || 'all'
  return new NextResponse(`\uFEFF${csv}`, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="invoices-${month}.csv"`,
      'Cache-Control': 'no-store',
    },
  })
}
