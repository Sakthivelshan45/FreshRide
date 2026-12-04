import { createAdminClient } from '@/lib/supabase/admin'
import type { Database, StockMovement } from '@/types/database'

export type InventoryVariant = Database['public']['Views']['admin_inventory_variant_stock']['Row']

export type InventoryMovement = StockMovement & {
  product_name: string | null
  variant_name: string | null
  sku: string | null
  order_number: string | null
  actor_name: string | null
}

export type InventorySnapshot = {
  variants: InventoryVariant[]
  metrics: {
    total_units: number
    committed_units: number
    low_stock_count: number
    out_of_stock_count: number
    retail_value: number
    current_period_units: number
    previous_period_units: number
  }
  daily_movements: Database['public']['Views']['admin_inventory_daily_movements']['Row'][]
  top_movers: Database['public']['Views']['admin_inventory_top_movers_30d']['Row'][]
  recent_movements: InventoryMovement[]
  past_cancellations: Database['public']['Views']['admin_inventory_unrestored_cancellations']['Row'][]
  generated_at: string
}

function requireData<T>(label: string, data: T | null, error: { message: string } | null): T {
  if (error || data === null) {
    console.error(`${label} failed:`, error)
    throw new Error(`Could not load inventory ${label.toLowerCase()}.`)
  }
  return data
}

export async function loadInventorySnapshot(): Promise<InventorySnapshot> {
  const supabase = createAdminClient()
  const now = new Date()
  const dailyStart = new Date(now)
  dailyStart.setUTCDate(dailyStart.getUTCDate() - 27)
  const today = now.toISOString().slice(0, 10)
  const dailyStartDate = dailyStart.toISOString().slice(0, 10)
  const currentPeriodStart = new Date(now)
  currentPeriodStart.setUTCDate(currentPeriodStart.getUTCDate() - 13)
  const previousPeriodStart = new Date(now)
  previousPeriodStart.setUTCDate(previousPeriodStart.getUTCDate() - 27)
  const currentPeriodDate = currentPeriodStart.toISOString().slice(0, 10)
  const previousPeriodDate = previousPeriodStart.toISOString().slice(0, 10)

  const [
    variantsResult,
    dailyResult,
    moversResult,
    recentResult,
    cancellationsResult,
  ] = await Promise.all([
    supabase
      .from('admin_inventory_variant_stock')
      .select('*')
      .order('product_name')
      .order('variant_name'),
    supabase
      .from('admin_inventory_daily_movements')
      .select('*')
      .gte('movement_date', dailyStartDate)
      .lte('movement_date', today)
      .order('movement_date'),
    supabase
      .from('admin_inventory_top_movers_30d')
      .select('*')
      .limit(8),
    supabase
      .from('stock_movements')
      .select('id, variant_id, delta, qty_before, qty_after, reason, note, order_id, created_by, created_at')
      .order('created_at', { ascending: false })
      .limit(10),
    supabase
      .from('admin_inventory_unrestored_cancellations')
      .select('*')
      .order('cancelled_at', { ascending: false })
      .limit(100),
  ])

  const variants = requireData('variant stock', variantsResult.data, variantsResult.error)
  const dailyMovements = requireData('daily movements', dailyResult.data, dailyResult.error)
  const topMovers = requireData('top movers', moversResult.data, moversResult.error)
  const recentRows = requireData('recent movements', recentResult.data, recentResult.error)
  const pastCancellations = requireData('past cancellations', cancellationsResult.data, cancellationsResult.error)

  const variantIds = [...new Set(recentRows.map((movement) => movement.variant_id))]
  const orderIds = [...new Set(recentRows.flatMap((movement) => movement.order_id ? [movement.order_id] : []))]
  const actorIds = [...new Set(recentRows.flatMap((movement) => movement.created_by ? [movement.created_by] : []))]

  const [movementVariants, movementOrders, movementActors] = await Promise.all([
    variantIds.length
      ? supabase.from('admin_inventory_variant_stock').select('variant_id, product_name, variant_name, sku').in('variant_id', variantIds)
      : Promise.resolve({ data: [], error: null }),
    orderIds.length
      ? supabase.from('orders').select('id, order_number').in('id', orderIds)
      : Promise.resolve({ data: [], error: null }),
    actorIds.length
      ? supabase.from('profiles').select('id, full_name').in('id', actorIds)
      : Promise.resolve({ data: [], error: null }),
  ])

  const variantDetails = requireData('movement variant details', movementVariants.data, movementVariants.error)
  const orderDetails = requireData('movement order details', movementOrders.data, movementOrders.error)
  const actorDetails = requireData('movement actor details', movementActors.data, movementActors.error)
  const variantById = new Map(variantDetails.map((variant) => [variant.variant_id, variant]))
  const orderById = new Map(orderDetails.map((order) => [order.id, order]))
  const actorById = new Map(actorDetails.map((actor) => [actor.id, actor]))

  const recentMovements: InventoryMovement[] = recentRows.map((movement) => {
    const variant = variantById.get(movement.variant_id)
    const order = movement.order_id ? orderById.get(movement.order_id) : undefined
    const actor = movement.created_by ? actorById.get(movement.created_by) : undefined
    return {
      ...movement,
      product_name: variant?.product_name ?? null,
      variant_name: variant?.variant_name ?? null,
      sku: variant?.sku ?? null,
      order_number: order?.order_number ?? null,
      actor_name: actor?.full_name ?? null,
    }
  })

  const metrics = variants.reduce((summary, variant) => ({
    total_units: summary.total_units + variant.on_hand,
    committed_units: summary.committed_units + variant.committed,
    low_stock_count: summary.low_stock_count + (variant.status === 'low' ? 1 : 0),
    out_of_stock_count: summary.out_of_stock_count + (variant.status === 'out' ? 1 : 0),
    retail_value: summary.retail_value + variant.on_hand * variant.price,
    current_period_units: summary.current_period_units,
    previous_period_units: summary.previous_period_units,
  }), {
    total_units: 0,
    committed_units: 0,
    low_stock_count: 0,
    out_of_stock_count: 0,
    retail_value: 0,
    current_period_units: 0,
    previous_period_units: 0,
  })

  for (const movement of dailyMovements) {
    if (movement.movement_date >= currentPeriodDate) {
      metrics.current_period_units += movement.units_moved
    } else if (movement.movement_date >= previousPeriodDate) {
      metrics.previous_period_units += movement.units_moved
    }
  }

  const dailyByDate = new Map(dailyMovements.map((movement) => [movement.movement_date, movement]))
  const filledDailyMovements = Array.from({ length: 28 }, (_, index) => {
    const date = new Date(previousPeriodStart)
    date.setUTCDate(date.getUTCDate() + index)
    const movementDate = date.toISOString().slice(0, 10)
    return dailyByDate.get(movementDate) ?? {
      movement_date: movementDate,
      movement_count: 0,
      units_moved: 0,
      net_change: 0,
    }
  })

  return {
    variants,
    metrics,
    daily_movements: filledDailyMovements,
    top_movers: topMovers,
    recent_movements: recentMovements,
    past_cancellations: pastCancellations,
    generated_at: now.toISOString(),
  }
}
