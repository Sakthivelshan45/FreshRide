import type { Metadata } from 'next'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import OrdersExportControls from '@/components/admin/OrdersExportControls'
import OrdersLiveView, { type AdminOrder } from '@/components/admin/OrdersLiveView'
import {
  EMPTY_ORDER_EXPORT_FILTERS,
  getOrderExportDateBounds,
  parseOrderExportFilters,
} from '@/lib/admin/orders-export'

export const metadata: Metadata = { title: 'Orders | Admin' }

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const rawSearchParams = await searchParams
  const filterParams = new URLSearchParams()
  for (const key of ['status', 'from', 'to', 'search']) {
    const value = rawSearchParams[key]
    if (typeof value === 'string') filterParams.set(key, value)
  }
  const parsedFilters = parseOrderExportFilters(filterParams)
  const filters = parsedFilters.error ? EMPTY_ORDER_EXPORT_FILTERS : parsedFilters.filters
  let orders: AdminOrder[] = []
  let loadError: string | null = null
  let paymentLoadError: string | null = null
  let productLoadError: string | null = null

  try {
    const supabase = await createClient()
    let query = supabase
      .from('orders')
      .select('*, order_items(variant_id, quantity, product_name, variant_name, unit_price, total_price)')
      .order('created_at', { ascending: false })
    const dateBounds = getOrderExportDateBounds(filters)
    if (dateBounds.fromInclusive) query = query.gte('created_at', dateBounds.fromInclusive)
    if (dateBounds.toExclusive) query = query.lt('created_at', dateBounds.toExclusive)
    const { data, error } = await query.limit(1000)
    if (error) {
      console.error('Admin orders load failed:', error)
      loadError = 'Could not load orders. Check your Supabase connection and run the latest order-details migration.'
    } else if (data) {
      const orderRows = data as unknown as Omit<AdminOrder, 'payment_status' | 'payment_created_at'>[]
      const paymentByOrder = new Map<string, { status: AdminOrder['payment_status']; created_at: string }>()
      const productNameByVariant = new Map<string, string>()
      if (orderRows.length) {
        try {
          const supabaseAdmin = createAdminClient()
          const { data: payments, error: paymentsError } = await supabaseAdmin
            .from('payments')
            .select('order_id, status, created_at')
            .in('order_id', orderRows.map((order) => order.id))
            .order('created_at', { ascending: false })

          if (paymentsError) {
            console.error('Admin order payment details load failed:', paymentsError)
            paymentLoadError = 'Payment details could not be fully loaded. Some payment badges may be incomplete.'
          } else {
            for (const payment of payments ?? []) {
              if (!paymentByOrder.has(payment.order_id)) paymentByOrder.set(payment.order_id, payment)
            }
          }

          const missingVariantIds = [...new Set(orderRows.flatMap((order) =>
            order.order_items.flatMap((item) =>
              !item.product_name?.trim() && item.variant_id ? [item.variant_id] : []
            )
          ))]
          if (missingVariantIds.length) {
            const { data: variants, error: variantsError } = await supabaseAdmin
              .from('product_variants')
              .select('id, product_id')
              .in('id', missingVariantIds)

            if (variantsError) {
              console.error('Admin order product names lookup failed:', variantsError)
              productLoadError = 'Some product names could not be resolved from their saved variants.'
            } else if (variants?.length) {
              const productIds = [...new Set(variants.map((variant) => variant.product_id))]
              const { data: products, error: productsError } = await supabaseAdmin
                .from('products')
                .select('id, name')
                .in('id', productIds)

              if (productsError) {
                console.error('Admin order product names lookup failed:', productsError)
                productLoadError = 'Some product names could not be resolved from their saved variants.'
              } else {
                const productNameById = new Map((products ?? []).map((product) => [product.id, product.name]))
                for (const variant of variants) {
                  const productName = productNameById.get(variant.product_id)
                  if (productName) productNameByVariant.set(variant.id, productName)
                }
              }
            }
          }
        } catch (error) {
          console.error('Admin order payment or product details load failed:', error)
          paymentLoadError = 'Payment details could not be fully loaded. Some payment badges may be incomplete.'
          productLoadError = 'Some product names could not be resolved from their saved variants.'
        }
      }

      orders = orderRows.map((order) => {
        const payment = paymentByOrder.get(order.id)
        return {
          ...order,
          order_items: order.order_items.map((item) => ({
            ...item,
            product_name: item.product_name?.trim() ||
              (item.variant_id ? productNameByVariant.get(item.variant_id) : undefined) ||
              null,
          })),
          payment_status: payment?.status ?? (order.status === 'paid' || order.status === 'failed' ? order.status : null),
          payment_created_at: payment?.created_at ?? null,
        }
      })
      if (
        !productLoadError &&
        orders.some((order) => order.order_items.some((item) => !item.product_name?.trim()))
      ) {
        productLoadError = 'Some older order items have no saved product name or linked variant. Apply migration 012 if needed; unlinked items may need manual correction.'
      }
    }
  } catch (error) {
    console.error('Admin orders load failed:', error)
    loadError = 'Could not load orders. Check your Supabase configuration.'
  }

  return (
    <div className="min-h-screen bg-light-bg">
      <div className="mx-auto max-w-7xl px-4 pb-8 pt-4 sm:px-6 lg:px-8">
        <div className="mb-3 flex justify-end">
          <Link href="/admin" className="inline-flex min-h-9 items-center rounded-lg px-3 text-sm font-medium text-green-secondary transition hover:bg-white hover:text-navy-dark">
            Back to dashboard
          </Link>
        </div>
        <OrdersExportControls filters={filters} />
        <OrdersLiveView
          initialOrders={orders}
          filters={filters}
          loadError={loadError}
          paymentLoadError={paymentLoadError}
          productLoadError={productLoadError}
        />
      </div>
    </div>
  )
}
