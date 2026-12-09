import type { createAdminClient } from '@/lib/supabase/admin'

type AdminClient = ReturnType<typeof createAdminClient>

export async function saveProductVariantCost(
  supabaseAdmin: AdminClient,
  variantId: string,
  costPrice: number | null
) {
  if (costPrice === null) {
    return supabaseAdmin
      .from('product_variant_costs')
      .delete()
      .eq('variant_id', variantId)
  }

  return supabaseAdmin
    .from('product_variant_costs')
    .upsert(
      { variant_id: variantId, cost_price: costPrice, updated_at: new Date().toISOString() },
      { onConflict: 'variant_id' }
    )
}
