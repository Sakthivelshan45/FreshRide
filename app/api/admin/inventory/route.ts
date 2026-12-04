import { NextResponse } from 'next/server'
import { z } from 'zod'
import { checkAdminAccess } from '@/lib/admin/authorization'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { STOCK_ADJUSTMENT_REASONS } from '@/lib/inventory/constants'
import { loadInventorySnapshot } from '@/lib/inventory/server'

const variantIdSchema = z.string().uuid()
const adjustmentSchema = z.object({
  variant_id: z.string().uuid(),
  delta: z.number().int().min(-2147483647).max(2147483647).refine((value) => value !== 0),
  reason: z.enum([
    STOCK_ADJUSTMENT_REASONS.restock,
    STOCK_ADJUSTMENT_REASONS.damaged,
    STOCK_ADJUSTMENT_REASONS.returned,
    STOCK_ADJUSTMENT_REASONS.correction,
    STOCK_ADJUSTMENT_REASONS.sample,
  ]),
  note: z.string().trim().max(1000).nullable().optional(),
})
const reorderSchema = z.object({
  variant_id: z.string().uuid(),
  reorder_at: z.number().int().min(0).max(2147483647),
})

async function loadVariantDetails(variantId: string) {
  const supabase = createAdminClient()
  const { data: variant, error: variantError } = await supabase
    .from('admin_inventory_variant_stock')
    .select('*')
    .eq('variant_id', variantId)
    .maybeSingle()
  if (variantError) {
    console.error('Inventory variant lookup failed:', variantError)
    return { response: NextResponse.json({ error: 'Could not load this variant.' }, { status: 500 }) }
  }
  if (!variant) return { response: NextResponse.json({ error: 'Variant not found.' }, { status: 404 }) }

  const { data: movements, error: movementError } = await supabase
    .from('stock_movements')
    .select('id, variant_id, delta, qty_before, qty_after, reason, note, order_id, created_by, created_at')
    .eq('variant_id', variantId)
    .order('created_at', { ascending: false })
    .limit(100)
  if (movementError) {
    console.error('Inventory variant movements lookup failed:', movementError)
    return { response: NextResponse.json({ error: 'Could not load variant movements.' }, { status: 500 }) }
  }

  const rows = movements ?? []
  const orderIds = [...new Set(rows.flatMap((movement) => movement.order_id ? [movement.order_id] : []))]
  const actorIds = [...new Set(rows.flatMap((movement) => movement.created_by ? [movement.created_by] : []))]
  const [ordersResult, actorsResult] = await Promise.all([
    orderIds.length
      ? supabase.from('orders').select('id, order_number').in('id', orderIds)
      : Promise.resolve({ data: [], error: null }),
    actorIds.length
      ? supabase.from('profiles').select('id, full_name').in('id', actorIds)
      : Promise.resolve({ data: [], error: null }),
  ])
  if (ordersResult.error) {
    console.error('Inventory movement order lookup failed:', ordersResult.error)
    return { response: NextResponse.json({ error: 'Could not load linked order details.' }, { status: 500 }) }
  }
  if (actorsResult.error) {
    console.error('Inventory movement actor lookup failed:', actorsResult.error)
    return { response: NextResponse.json({ error: 'Could not load movement actor details.' }, { status: 500 }) }
  }

  const orderById = new Map((ordersResult.data ?? []).map((order) => [order.id, order.order_number]))
  const actorById = new Map((actorsResult.data ?? []).map((actor) => [actor.id, actor.full_name]))
  const detailMovements = rows.map((movement) => ({
    ...movement,
    order_number: movement.order_id ? orderById.get(movement.order_id) ?? null : null,
    actor_name: movement.created_by ? actorById.get(movement.created_by) ?? null : null,
  }))

  return {
    response: NextResponse.json({
      variant,
      movements: detailMovements,
      truncated: rows.length === 100,
    }),
  }
}

export async function GET(request: Request) {
  const access = await checkAdminAccess('staff')
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status })
  }

  const variantId = new URL(request.url).searchParams.get('variant_id')
  if (variantId) {
    const parsedId = variantIdSchema.safeParse(variantId)
    if (!parsedId.success) return NextResponse.json({ error: 'Invalid variant ID.' }, { status: 400 })
    const result = await loadVariantDetails(parsedId.data)
    return result.response
  }

  try {
    return NextResponse.json(await loadInventorySnapshot())
  } catch (error) {
    console.error('Inventory snapshot request failed:', error)
    return NextResponse.json({ error: 'Could not load inventory. Please retry.' }, { status: 500 })
  }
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
  const parsed = adjustmentSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Provide a non-zero whole quantity and valid adjustment reason.' }, { status: 400 })
  }

  const supabase = await createClient()
  const { data: quantity, error } = await supabase.rpc('adjust_stock', {
    p_variant_id: parsed.data.variant_id,
    p_delta: parsed.data.delta,
    p_reason: parsed.data.reason,
    p_note: parsed.data.note ?? null,
    p_order_id: null,
  })
  if (error) {
    if (error.message.startsWith('Only ') || error.message.includes('supported limit')) {
      return NextResponse.json({ error: error.message }, { status: 409 })
    }
    if (error.message.includes('Only active admins')) {
      return NextResponse.json({ error: error.message }, { status: 403 })
    }
    console.error('Inventory stock adjustment failed:', error)
    return NextResponse.json({ error: 'Could not adjust stock. Please retry.' }, { status: 500 })
  }

  return NextResponse.json({ success: true, available: quantity })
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
  const parsed = reorderSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: 'Provide a valid reorder level.' }, { status: 400 })

  const supabase = createAdminClient()
  const { data: variant, error } = await supabase
    .from('product_variants')
    .update({ low_stock_threshold: parsed.data.reorder_at, updated_at: new Date().toISOString() })
    .eq('id', parsed.data.variant_id)
    .select('id, low_stock_threshold')
    .maybeSingle()
  if (error) {
    console.error('Inventory reorder level update failed:', error)
    return NextResponse.json({ error: 'Could not update reorder level.' }, { status: 500 })
  }
  if (!variant) return NextResponse.json({ error: 'Variant not found.' }, { status: 404 })

  return NextResponse.json({ success: true, reorder_at: variant.low_stock_threshold ?? 10 })
}
