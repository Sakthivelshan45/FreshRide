import { z } from 'zod'
import type { Json } from '@/types/database'

export type QuoteStatus = 'draft' | 'sent' | 'accepted' | 'rejected' | 'expired'

export function getTodayInIndia() {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  return `${parts.find((part) => part.type === 'year')?.value}-${parts.find((part) => part.type === 'month')?.value}-${parts.find((part) => part.type === 'day')?.value}`
}

export const quoteInputSchema = z.object({
  enquiry_id: z.string().uuid(),
  items: z.array(z.object({
    description: z.string().trim().min(1).max(200),
    quantity: z.coerce.number().int().min(1).max(100000),
    unit_price_rupees: z.string().regex(/^\d+(?:\.\d{1,2})?$/, 'Enter a price with no more than two decimal places.'),
    gst_rate_percent: z.coerce.number().int().min(0).max(100),
  }).strict()).min(1).max(50),
  discount_rupees: z.string().regex(/^\d+(?:\.\d{1,2})?$/, 'Enter a valid discount.'),
  valid_until: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: z.string().trim().max(5000),
  terms: z.string().trim().max(5000),
}).strict()

export type QuoteInput = z.infer<typeof quoteInputSchema>
export type QuoteLine = {
  description: string
  quantity: number
  unit_price_paise: number
  gst_rate_bps: number
  taxable_value_paise: number
  tax_paise: number
  total_paise: number
}

export type QuoteSnapshot = {
  seller_snapshot: Record<string, string>
  buyer_snapshot: Record<string, string>
  items: QuoteLine[]
  subtotal_paise: number
  discount_paise: number
  taxable_value_paise: number
  total_tax_paise: number
  total_paise: number
  notes: string
  terms: string
}

function isRecord(value: Json | undefined): value is { [key: string]: Json | undefined } {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function numberField(value: Json | undefined) {
  return typeof value === 'number' && Number.isSafeInteger(value) ? value : null
}

function stringRecord(value: Json | undefined): Record<string, string> {
  if (!isRecord(value)) return {}
  return Object.fromEntries(
    Object.entries(value).flatMap(([key, field]) =>
      typeof field === 'string' ? [[key, field]] : []
    )
  )
}

export function parseQuoteSnapshot(value: Json): QuoteSnapshot | null {
  if (!isRecord(value) || !Array.isArray(value.items)) return null
  const items: QuoteLine[] = []
  for (const candidate of value.items) {
    if (!isRecord(candidate)) return null
    const description = candidate.description
    const quantity = numberField(candidate.quantity)
    const unitPrice = numberField(candidate.unit_price_paise)
    const gstRate = numberField(candidate.gst_rate_bps)
    const taxable = numberField(candidate.taxable_value_paise)
    const tax = numberField(candidate.tax_paise)
    const total = numberField(candidate.total_paise)
    if (
      typeof description !== 'string' ||
      quantity === null || unitPrice === null || gstRate === null ||
      taxable === null || tax === null || total === null
    ) return null
    items.push({
      description,
      quantity,
      unit_price_paise: unitPrice,
      gst_rate_bps: gstRate,
      taxable_value_paise: taxable,
      tax_paise: tax,
      total_paise: total,
    })
  }

  const subtotal = numberField(value.subtotal_paise)
  const discount = numberField(value.discount_paise)
  const taxable = numberField(value.taxable_value_paise)
  const totalTax = numberField(value.total_tax_paise)
  const total = numberField(value.total_paise)
  if (subtotal === null || discount === null || taxable === null || totalTax === null || total === null) return null

  return {
    seller_snapshot: stringRecord(value.seller_snapshot),
    buyer_snapshot: stringRecord(value.buyer_snapshot),
    items,
    subtotal_paise: subtotal,
    discount_paise: discount,
    taxable_value_paise: taxable,
    total_tax_paise: totalTax,
    total_paise: total,
    notes: typeof value.notes === 'string' ? value.notes : '',
    terms: typeof value.terms === 'string' ? value.terms : '',
  }
}

export function getEffectiveQuoteStatus(
  status: QuoteStatus,
  validUntil: string | null,
  today = getTodayInIndia()
): QuoteStatus {
  if ((status === 'draft' || status === 'sent') && validUntil && validUntil < today) return 'expired'
  return status
}

export function formatQuoteMoney(paise: number) {
  return `₹${new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(paise / 100)}`
}

export function formatQuoteDate(value: string | null) {
  if (!value) return '—'
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00+05:30`) : new Date(value)
  if (Number.isNaN(date.valueOf())) return '—'
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }).format(date)
}
