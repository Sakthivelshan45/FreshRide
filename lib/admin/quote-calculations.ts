import { allocateProportionally, toPaise } from '@/lib/gst/money'
import { calculateTax } from '@/lib/gst/tax'
import type { QuoteInput } from '@/lib/admin/quotes'
import type { Json } from '@/types/database'

export type QuotePartySnapshot = {
  business_name: string
  contact_person: string
  email: string
  phone: string
  business_type: string
  quantity: string
  location: string
  gstin: string
}

function sumSafe(values: number[]) {
  const total = values.reduce((sum, value) => sum + BigInt(value), BigInt(0))
  if (total > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError('Quote total exceeds the supported safe integer range.')
  }
  return Number(total)
}

export function calculateQuoteSnapshot(
  input: QuoteInput,
  sellerSnapshot: Record<string, string>,
  buyerSnapshot: QuotePartySnapshot
) {
  const lineBasePaise = input.items.map((item) => {
    const unitPricePaise = toPaise(item.unit_price_rupees)
    if (unitPricePaise <= 0) throw new RangeError('Unit prices must be greater than zero.')
    const lineTotal = BigInt(unitPricePaise) * BigInt(item.quantity)
    if (lineTotal > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new RangeError('A line item exceeds the supported safe integer range.')
    }
    return Number(lineTotal)
  })
  const subtotalPaise = sumSafe(lineBasePaise)
  const discountPaise = toPaise(input.discount_rupees)
  if (discountPaise > subtotalPaise) throw new RangeError('Discount cannot exceed the subtotal.')

  const discountByLine = allocateProportionally(discountPaise, lineBasePaise)
  const items = input.items.map((item, index) => {
    const unitPricePaise = toPaise(item.unit_price_rupees)
    const taxableValuePaise = lineBasePaise[index] - discountByLine[index]
    const tax = calculateTax({
      amountPaise: taxableValuePaise,
      gstRateBps: item.gst_rate_percent * 100,
      priceIncludesGst: false,
      isInterState: true,
    })
    return {
      description: item.description,
      quantity: item.quantity,
      unit_price_paise: unitPricePaise,
      gst_rate_bps: item.gst_rate_percent * 100,
      taxable_value_paise: taxableValuePaise,
      tax_paise: tax.totalTaxPaise,
      total_paise: tax.totalPaise,
    }
  })
  const taxableValuePaise = sumSafe(items.map((item) => item.taxable_value_paise))
  const totalTaxPaise = sumSafe(items.map((item) => item.tax_paise))
  const totalPaise = sumSafe(items.map((item) => item.total_paise))
  const quoteData: Json = {
    seller_snapshot: sellerSnapshot,
    buyer_snapshot: buyerSnapshot,
    items,
    subtotal_paise: subtotalPaise,
    discount_paise: discountPaise,
    taxable_value_paise: taxableValuePaise,
    total_tax_paise: totalTaxPaise,
    total_paise: totalPaise,
    notes: input.notes,
    terms: input.terms,
  }

  return { quoteData, subtotalPaise, discountPaise, totalTaxPaise, totalPaise }
}
