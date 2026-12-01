import type { createAdminClient } from '@/lib/supabase/admin'

const DEFAULT_STANDARD_SHIPPING_PAISE = 9900
const DEFAULT_FREE_SHIPPING_THRESHOLD_PAISE = 99900

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export async function getShippingChargePaise(
  supabaseAdmin: ReturnType<typeof createAdminClient>,
  subtotalAfterDiscountPaise: number
) {
  const { data, error } = await supabaseAdmin
    .from('business_settings')
    .select('shipping_rates')
    .eq('id', true)
    .maybeSingle()

  if (error) {
    if (error.code === '42P01' || error.code === 'PGRST205') {
      console.warn('Business settings migration is not applied; using current standard shipping defaults.')
      return subtotalAfterDiscountPaise >= DEFAULT_FREE_SHIPPING_THRESHOLD_PAISE
        ? 0
        : DEFAULT_STANDARD_SHIPPING_PAISE
    }
    throw error
  }

  if (!data?.shipping_rates) {
    return subtotalAfterDiscountPaise >= DEFAULT_FREE_SHIPPING_THRESHOLD_PAISE
      ? 0
      : DEFAULT_STANDARD_SHIPPING_PAISE
  }
  if (!isRecord(data.shipping_rates)) {
    throw new Error('Configured shipping rates have an invalid format.')
  }

  const fee = data.shipping_rates.standard_fee_paise
  const threshold = data.shipping_rates.free_shipping_threshold_paise
  if (
    typeof fee !== 'number' || !Number.isSafeInteger(fee) || fee < 0 ||
    typeof threshold !== 'number' || !Number.isSafeInteger(threshold) || threshold < 0
  ) {
    throw new Error('Configured shipping rates must be non-negative integer paise amounts.')
  }
  return subtotalAfterDiscountPaise >= threshold ? 0 : fee
}
