import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import AdminDashboard, { type DashboardOrder, type DashboardProduct } from '@/components/admin/AdminDashboard'
import {
  estimateGrossProfit,
  getDashboardDateRange,
  isRevenueOrder,
  type RevenueOrder,
} from '@/lib/admin/dashboard-data'

export const metadata: Metadata = { title: 'Dashboard | Admin' }
export const dynamic = 'force-dynamic'

const PAGE_SIZE = 1000
const ORDER_QUERY_FIELDS =
  'id, order_number, customer_name, customer_phone, subtotal, discount, total, status, fulfillment_status, payment_method, created_at'

type OrderSummary = RevenueOrder & {
  subtotal: number
  discount: number
  order_number: string
  customer_name: string
  customer_phone: string
  payment_method: 'razorpay' | 'cod'
  created_at: string
}

async function loadOrdersInRange(
  supabaseAdmin: ReturnType<typeof createAdminClient>,
  start: string,
  end: string
) {
  const rows: OrderSummary[] = []

  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await supabaseAdmin
      .from('orders')
      .select(ORDER_QUERY_FIELDS)
      .gte('created_at', start)
      .lt('created_at', end)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1)

    if (error) {
      console.error('Admin dashboard order analytics load failed:', error)
      throw new Error('Could not load sales analytics.')
    }

    rows.push(...(data as OrderSummary[]))
    if (data.length < PAGE_SIZE) break
  }

  return rows
}

async function loadPaymentStatuses(
  supabaseAdmin: ReturnType<typeof createAdminClient>,
  orderIds: string[]
) {
  const statuses = new Map<string, string>()

  for (let offset = 0; offset < orderIds.length; offset += 200) {
    const ids = orderIds.slice(offset, offset + 200)
    const { data, error } = await supabaseAdmin
      .from('payments')
      .select('order_id, status, created_at')
      .in('order_id', ids)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })

    if (error) {
      console.error('Admin dashboard payment status load failed:', error)
      throw new Error('Could not load payment analytics.')
    }

    for (const payment of data) {
      if (!statuses.has(payment.order_id)) statuses.set(payment.order_id, payment.status)
    }
  }

  return statuses
}

function getDateKey(value: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(value))
  const values = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]))
  return `${values.year}-${values.month}-${values.day}`
}

function getDateLabel(value: string, dayCount: number) {
  const date = new Date(`${value}T00:00:00+05:30`)
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: dayCount > 365 ? '2-digit' : undefined,
    timeZone: 'Asia/Kolkata',
  }).format(date)
}

export default async function AdminDashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = await searchParams
  const getParam = (key: string) => typeof params[key] === 'string' ? params[key] as string : undefined
  const dateRange = getDashboardDateRange(getParam('period'), getParam('from'), getParam('to'))

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/account/login')

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('full_name, is_admin, is_active, admin_role')
    .eq('id', user.id)
    .single()

  if (profileError || !profile?.is_admin || !profile.is_active) redirect('/account')
  const canViewProfit = (profile.admin_role ?? 'owner') === 'owner'

  const supabaseAdmin = createAdminClient()
  const todayInIndia = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
  const [
    periodOrders,
    { data: recentData, error: recentError },
    { data: productsData, error: productsError },
    { data: costData, error: costError },
    { count: pendingOrderCount, error: pendingError },
    { count: activeProductCount, error: activeProductError },
    { count: followUpsDueToday, error: followUpsError },
  ] = await Promise.all([
    loadOrdersInRange(supabaseAdmin, dateRange.previousStartInclusive, dateRange.endExclusive),
    supabaseAdmin
      .from('orders')
      .select(`${ORDER_QUERY_FIELDS}, order_items(product_name, variant_name, quantity)`)
      .order('created_at', { ascending: false })
      .limit(100),
    supabaseAdmin
      .from('products')
      .select('id, name, slug, is_active, product_variants(id, name, price, stock, low_stock_threshold, is_active), product_images(url, alt, is_primary)')
      .order('created_at', { ascending: false }),
    canViewProfit
      ? supabaseAdmin.from('product_variant_costs').select('variant_id, cost_price')
      : Promise.resolve({
          data: [] as { variant_id: string; cost_price: number }[],
          error: null,
        }),
    supabaseAdmin.from('orders').select('id', { count: 'exact', head: true }).eq('fulfillment_status', 'pending'),
    supabaseAdmin.from('products').select('id', { count: 'exact', head: true }).eq('is_active', true),
    supabaseAdmin.from('business_enquiries').select('id', { count: 'exact', head: true })
      .eq('follow_up_at', todayInIndia).in('status', ['new', 'contacted', 'quoted']),
  ])

  if (recentError) {
    console.error('Admin dashboard recent orders load failed:', recentError)
    throw new Error('Could not load recent orders.')
  }
  if (productsError) {
    console.error('Admin dashboard product overview load failed:', productsError)
    throw new Error('Could not load the product overview.')
  }
  if (costError) {
    console.error('Admin dashboard product cost load failed:', costError)
    throw new Error('Could not load profit analytics.')
  }
  if (pendingError) {
    console.error('Admin dashboard pending order count failed:', pendingError)
    throw new Error('Could not load pending order totals.')
  }
  if (activeProductError) {
    console.error('Admin dashboard active product count failed:', activeProductError)
    throw new Error('Could not load active product totals.')
  }
  if (followUpsError) {
    console.error('Admin dashboard follow-up count failed:', followUpsError)
    throw new Error('Could not load follow-ups due today.')
  }

  const recentOrders = (recentData ?? []) as Array<OrderSummary & {
    order_items: { product_name: string | null; variant_name: string; quantity: number }[]
  }>
  const orderIds = [...new Set([
    ...periodOrders.map((order) => order.id),
    ...recentOrders.map((order) => order.id),
  ])]
  const paymentStatuses = await loadPaymentStatuses(supabaseAdmin, orderIds)

  const currentOrders = periodOrders.filter((order) =>
    order.created_at >= dateRange.startInclusive && order.created_at < dateRange.endExclusive
  )
  const previousOrders = periodOrders.filter((order) =>
    order.created_at >= dateRange.previousStartInclusive && order.created_at < dateRange.previousEndExclusive
  )
  const currentRevenueOrders = currentOrders.filter((order) =>
    isRevenueOrder(order, paymentStatuses.get(order.id))
  )
  const previousRevenueOrders = previousOrders.filter((order) =>
    isRevenueOrder(order, paymentStatuses.get(order.id))
  )
  const currentRevenue = currentRevenueOrders.reduce((total, order) => total + Number(order.total ?? 0), 0)
  const previousRevenue = previousRevenueOrders.reduce((total, order) => total + Number(order.total ?? 0), 0)

  const bucketSize = Math.max(1, Math.ceil(dateRange.dayCount / 90))
  const buckets = Array.from({ length: Math.ceil(dateRange.dayCount / bucketSize) }, (_, index) => {
    const date = new Date(`${dateRange.from}T00:00:00Z`)
    date.setUTCDate(date.getUTCDate() + index * bucketSize)
    const key = date.toISOString().slice(0, 10)
    return {
      date: key,
      label: getDateLabel(key, dateRange.dayCount),
      revenue: 0,
      orders: 0,
      estimatedProfit: 0,
    }
  })

  for (const order of currentOrders) {
    const date = getDateKey(order.created_at)
    const dayIndex = Math.floor(
      (new Date(`${date}T00:00:00Z`).getTime() - new Date(`${dateRange.from}T00:00:00Z`).getTime()) /
        86_400_000
    )
    const bucket = buckets[Math.floor(dayIndex / bucketSize)]
    if (!bucket) continue
    bucket.orders += 1
  }
  for (const order of currentRevenueOrders) {
    const date = getDateKey(order.created_at)
    const dayIndex = Math.floor(
      (new Date(`${date}T00:00:00Z`).getTime() - new Date(`${dateRange.from}T00:00:00Z`).getTime()) /
        86_400_000
    )
    const bucket = buckets[Math.floor(dayIndex / bucketSize)]
    if (bucket) bucket.revenue += Number(order.total ?? 0)
  }

  const products = (productsData ?? []) as Array<{
    id: string
    name: string
    slug: string
    is_active: boolean
    product_variants: { id: string; name: string; price: number; stock: number; low_stock_threshold: number | null; is_active: boolean }[]
    product_images: { url: string; alt: string | null; is_primary: boolean }[]
  }>
  const productByVariant = new Map<string, string>()
  for (const product of products) {
    for (const variant of product.product_variants ?? []) {
      productByVariant.set(variant.id, product.id)
    }
  }

  const currentRevenueOrderIds = new Set(currentRevenueOrders.map((order) => order.id))
  const revenueOrders = [...currentRevenueOrders, ...previousRevenueOrders]
  const eligibleOrderIds = (canViewProfit ? revenueOrders : currentRevenueOrders).map((order) => order.id)
  const productSales = new Map<string, number>()
  const itemsByOrder = new Map<string, Array<{
    variant_id: string | null
    quantity: number
    total_price: number
  }>>()
  for (let offset = 0; offset < eligibleOrderIds.length; offset += 100) {
    const ids = eligibleOrderIds.slice(offset, offset + 100)
    for (let itemOffset = 0; ; itemOffset += PAGE_SIZE) {
      const { data, error } = await supabaseAdmin
        .from('order_items')
        .select('order_id, variant_id, product_name, quantity, total_price')
        .in('order_id', ids)
        .range(itemOffset, itemOffset + PAGE_SIZE - 1)

      if (error) {
        console.error('Admin dashboard product sales load failed:', error)
        throw new Error('Could not load product sales.')
      }

      for (const item of data) {
        if (currentRevenueOrderIds.has(item.order_id)) {
          const productId = item.variant_id ? productByVariant.get(item.variant_id) : undefined
          if (productId) {
            productSales.set(productId, (productSales.get(productId) ?? 0) + item.quantity)
          }
        }
        const orderItems = itemsByOrder.get(item.order_id) ?? []
        orderItems.push({
          variant_id: item.variant_id,
          quantity: item.quantity,
          total_price: Number(item.total_price ?? 0),
        })
        itemsByOrder.set(item.order_id, orderItems)
      }
      if (data.length < PAGE_SIZE) break
    }
  }

  const costsByVariant = new Map((costData ?? []).map((cost) => [cost.variant_id, Number(cost.cost_price)]))
  const profitByOrder = new Map(revenueOrders.map((order) => [
    order.id,
    estimateGrossProfit(
      { subtotal: Number(order.subtotal ?? 0), discount: Number(order.discount ?? 0) },
      itemsByOrder.get(order.id) ?? [],
      costsByVariant
    ),
  ]))
  for (const order of currentRevenueOrders) {
    const date = getDateKey(order.created_at)
    const dayIndex = Math.floor(
      (new Date(`${date}T00:00:00Z`).getTime() - new Date(`${dateRange.from}T00:00:00Z`).getTime()) /
        86_400_000
    )
    const bucket = buckets[Math.floor(dayIndex / bucketSize)]
    if (bucket) bucket.estimatedProfit += profitByOrder.get(order.id)?.profit ?? 0
  }
  const currentProfitCoverage = currentRevenueOrders.reduce((coverage, order) => {
    const estimate = profitByOrder.get(order.id)
    return {
      profit: coverage.profit + (estimate?.profit ?? 0),
      costedUnits: coverage.costedUnits + (estimate?.costedUnits ?? 0),
      totalUnits: coverage.totalUnits + (estimate?.totalUnits ?? 0),
    }
  }, { profit: 0, costedUnits: 0, totalUnits: 0 })
  const previousEstimatedProfit = previousRevenueOrders.reduce(
    (total, order) => total + (profitByOrder.get(order.id)?.profit ?? 0),
    0
  )
  const previousProfitCoverage = previousRevenueOrders.reduce(
    (coverage, order) => {
      const estimate = profitByOrder.get(order.id)
      return {
        costedUnits: coverage.costedUnits + (estimate?.costedUnits ?? 0),
        totalUnits: coverage.totalUnits + (estimate?.totalUnits ?? 0),
      }
    },
    { costedUnits: 0, totalUnits: 0 }
  )

  const dashboardProducts: DashboardProduct[] = products.map((product) => {
    const primaryImage = product.product_images.find((image) => image.is_primary) ?? product.product_images[0]
    const activeVariants = product.product_variants.filter((variant) => variant.is_active)
    const prices = activeVariants.map((variant) => Number(variant.price)).filter((price) => price > 0)
    const stock = product.product_variants.reduce((sum, variant) => sum + Number(variant.stock ?? 0), 0)
    return {
      id: product.id,
      name: product.name,
      slug: product.slug,
      isActive: product.is_active,
      imageUrl: primaryImage?.url ?? null,
      price: prices.length ? Math.min(...prices) : null,
      stock,
      unitsSold: productSales.get(product.id) ?? 0,
      comingSoon: product.product_variants.some((variant) => Number(variant.price) === 0),
    }
  }).sort((a, b) => b.unitsSold - a.unitsSold)
  const lowStockProductCount = products.filter((product) =>
    product.is_active && product.product_variants.some((variant) =>
      variant.is_active && variant.stock <= (variant.low_stock_threshold ?? 10)
    )
  ).length

  const dashboardOrders: DashboardOrder[] = recentOrders.map((order) => ({
    id: order.id,
    orderNumber: order.order_number,
    customerName: order.customer_name,
    customerPhone: order.customer_phone,
    createdAt: order.created_at,
    total: Number(order.total ?? 0),
    paymentMethod: order.payment_method,
    paymentStatus: paymentStatuses.get(order.id) ?? order.status,
    fulfillmentStatus: order.fulfillment_status,
    products: order.order_items.map((item) => item.product_name?.trim() || item.variant_name)
      .filter(Boolean)
      .join(', '),
  }))

  const displayName =
    profile.full_name?.trim() ||
    (typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name.trim() : '') ||
    user.email?.split('@')[0] ||
    'Admin'

  return (
    <AdminDashboard
      adminName={displayName}
      orders={dashboardOrders}
      products={dashboardProducts}
      chart={buckets}
      dateRange={dateRange}
      canViewProfit={canViewProfit}
      currentRevenue={currentRevenue}
      previousRevenue={previousRevenue}
      currentEstimatedProfit={currentProfitCoverage.costedUnits > 0 ? currentProfitCoverage.profit : null}
      previousEstimatedProfit={previousProfitCoverage.costedUnits > 0 ? previousEstimatedProfit : null}
      profitCostedUnits={currentProfitCoverage.costedUnits}
      profitTotalUnits={currentProfitCoverage.totalUnits}
      currentOrderCount={currentOrders.length}
      previousOrderCount={previousOrders.length}
      pendingOrderCount={pendingOrderCount ?? 0}
      activeProductCount={activeProductCount ?? 0}
      lowStockProductCount={lowStockProductCount}
      followUpsDueToday={followUpsDueToday ?? 0}
    />
  )
}
