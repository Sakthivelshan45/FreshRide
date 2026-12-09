'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useReducedMotion,
} from 'framer-motion'
import {
  ArrowRight,
  Banknote,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Search,
  ShoppingBag,
  Truck,
  X,
} from 'lucide-react'
import type { Database } from '@/types/database'
import type { OrderExportFilters } from '@/lib/admin/orders-export'
import { getOrderExportDateBounds } from '@/lib/admin/orders-export'
import { canMarkCodOrderPaid } from '@/lib/admin/cod-payment'
import { formatPrice } from '@/lib/utils/helpers'
import { createClient } from '@/lib/supabase/client'
import { useRealtimeTable, type AdminRealtimeChange, type AdminRealtimeListener } from '@/lib/hooks/useRealtimeTable'
import { useInitialRows } from '@/lib/hooks/useInitialRows'
import { fetchAdminMutation } from '@/lib/admin/admin-toast'
import { StatusBadge as SharedStatusBadge } from '@/components/admin/AdminPrimitives'
import OrderInvoiceButton from '@/components/admin/OrderInvoiceButton'
import OrderRefundAction from '@/components/admin/OrderRefundAction'

type AdminOrderItem = Pick<
  Database['public']['Tables']['order_items']['Row'],
  'variant_id' | 'quantity' | 'product_name' | 'variant_name' | 'unit_price' | 'total_price'
>
type PaymentStatus = Database['public']['Tables']['payments']['Row']['status']

export type AdminOrder = Pick<
  Database['public']['Tables']['orders']['Row'],
  | 'id'
  | 'order_number'
  | 'customer_name'
  | 'customer_email'
  | 'customer_phone'
  | 'shipping_address'
  | 'status'
  | 'fulfillment_status'
  | 'payment_method'
  | 'subtotal'
  | 'discount'
  | 'shipping'
  | 'total'
  | 'notes'
  | 'tracking_number'
  | 'courier_name'
  | 'tracking_url'
  | 'shipped_at'
  | 'estimated_delivery_at'
  | 'created_at'
> & {
  order_items: AdminOrderItem[]
  payment_status: PaymentStatus | null
  payment_created_at: string | null
}

const ORDER_SELECT =
  'id, order_number, customer_name, customer_email, customer_phone, shipping_address, status, fulfillment_status, payment_method, subtotal, discount, shipping, total, notes, tracking_number, courier_name, tracking_url, shipped_at, estimated_delivery_at, created_at, order_items(variant_id, quantity, product_name, variant_name, unit_price, total_price)'

const ORDER_PAGE_SIZE = 20
const ORDER_FETCH_LIMIT = 1000
const STATUS_TABS = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'processing', label: 'Processing' },
  { value: 'shipped', label: 'Shipped' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'refunded', label: 'Refunded' },
] as const

type StatusTab = (typeof STATUS_TABS)[number]['value']
type NextAction = { status: 'confirmed' | 'shipped' | 'delivered'; label: string }

const NEXT_ACTIONS: Partial<Record<AdminOrder['fulfillment_status'], NextAction>> = {
  pending: { status: 'confirmed', label: 'Confirm order' },
  confirmed: { status: 'shipped', label: 'Mark shipped' },
  processing: { status: 'shipped', label: 'Mark shipped' },
  shipped: { status: 'delivered', label: 'Mark delivered' },
}

function getAddressValue(address: AdminOrder['shipping_address'], key: string): string {
  if (typeof address !== 'object' || address === null || Array.isArray(address)) return ''
  const value = address[key]
  return typeof value === 'string' ? value.trim() : ''
}

function getPaymentStatus(order: AdminOrder) {
  if (order.payment_status === 'refunded' || order.fulfillment_status === 'refunded') {
    return { label: 'Refunded', status: 'refunded' }
  }
  if (order.status === 'paid' || order.payment_status === 'paid') {
    return { label: 'Paid', status: 'paid' }
  }
  if (order.status === 'failed' || order.payment_status === 'failed') {
    return { label: 'Failed', status: 'failed' }
  }
  if (order.payment_method === 'cod') return { label: 'COD, unpaid', status: 'pending' }
  return { label: 'Pending', status: 'pending' }
}

function formatOrderDate(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Date unavailable'
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

function getOrderItemsPreview(items: AdminOrderItem[]) {
  if (!items.length) return 'Product details unavailable'
  const visibleItems = items.slice(0, 2).map((item) => {
    const name = item.product_name?.trim()
    const variant = item.variant_name?.trim()
    if (!name) return `Product name unavailable${variant ? ` (${variant})` : ''} × ${item.quantity}`
    const variantLabel = variant && variant !== name ? ` (${variant})` : ''
    return `${name}${variantLabel} × ${item.quantity}`
  })
  const remainingCount = items.length - visibleItems.length
  return remainingCount ? `${visibleItems.join(' · ')} · +${remainingCount} more` : visibleItems.join(' · ')
}

function matchesDateFilters(order: AdminOrder, filters: OrderExportFilters) {
  const { fromInclusive, toExclusive } = getOrderExportDateBounds(filters)
  const createdAt = new Date(order.created_at).getTime()
  if (fromInclusive && createdAt < new Date(fromInclusive).getTime()) return false
  if (toExclusive && createdAt >= new Date(toExclusive).getTime()) return false
  return true
}

async function fetchOrderById(id: string): Promise<AdminOrder | null> {
  const supabase = createClient()
  const { data, error } = await supabase
    .from('orders')
    .select(ORDER_SELECT)
    .eq('id', id)
    .maybeSingle()

  if (error) throw error
  if (!data) return null
  return {
    ...(data as unknown as Omit<AdminOrder, 'payment_status' | 'payment_created_at'>),
    payment_status: null,
    payment_created_at: null,
  }
}

function StatusBadge({ status }: { status: string }) {
  return <SharedStatusBadge status={status} />
}

function PaymentBadge({ order }: { order: AdminOrder }) {
  const payment = getPaymentStatus(order)
  return <SharedStatusBadge status={payment.status} label={payment.label} />
}

type ShippingDetails = {
  courier_name: string
  tracking_number: string
  tracking_url: string | null
  shipped_at: string
  estimated_delivery_at: string | null
}

function ShippingForm({
  onCancel,
  onSubmit,
  saving,
}: {
  onCancel: () => void
  onSubmit: (details: ShippingDetails) => void
  saving: boolean
}) {
  const [courier, setCourier] = useState('')
  const [trackingNumber, setTrackingNumber] = useState('')
  const [trackingUrl, setTrackingUrl] = useState('')
  const [estimatedDelivery, setEstimatedDelivery] = useState('')
  const [error, setError] = useState('')
  const inputClass = 'mt-1 block min-h-10 w-full rounded-lg border border-silver bg-white px-3 text-sm text-navy-dark outline-none focus:border-green-primary focus:ring-2 focus:ring-green-primary/20'

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const url = trackingUrl.trim()
    if (url && !/^https?:\/\//i.test(url)) {
      setError('Tracking link must start with https:// or http://.')
      return
    }
    onSubmit({
      courier_name: courier.trim(),
      tracking_number: trackingNumber.trim(),
      tracking_url: url || null,
      shipped_at: new Date().toISOString(),
      estimated_delivery_at: estimatedDelivery || null,
    })
  }

  return (
    <form onSubmit={submit} className="w-full space-y-3 rounded-xl border border-silver bg-white p-4 md:max-w-xl">
      <h3 className="text-sm font-semibold text-navy-dark">Shipment details</h3>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-medium text-slate-700">Courier name *
          <input className={inputClass} value={courier} onChange={(event) => setCourier(event.target.value)} required maxLength={100} />
        </label>
        <label className="text-xs font-medium text-slate-700">Tracking number / AWB *
          <input className={inputClass} value={trackingNumber} onChange={(event) => setTrackingNumber(event.target.value)} required maxLength={120} />
        </label>
        <label className="text-xs font-medium text-slate-700 sm:col-span-2">Tracking link
          <input className={inputClass} type="url" value={trackingUrl} onChange={(event) => setTrackingUrl(event.target.value)} placeholder="https://…" maxLength={2048} />
        </label>
        <label className="text-xs font-medium text-slate-700">Estimated delivery date
          <input className={inputClass} type="date" value={estimatedDelivery} onChange={(event) => setEstimatedDelivery(event.target.value)} />
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={saving} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-green-primary px-4 py-2 text-sm font-semibold text-white hover:bg-green-primary/90 disabled:opacity-60">
          {saving && <Loader2 aria-hidden="true" size={15} className="animate-spin" />} Confirm shipment
        </button>
        <button type="button" onClick={onCancel} disabled={saving} className="min-h-10 rounded-lg border border-silver px-4 py-2 text-sm font-medium text-navy-dark hover:bg-slate-50">Cancel</button>
      </div>
    </form>
  )
}

function OrderSkeletonRows() {
  return (
    <div aria-label="Loading orders" aria-busy="true" className="space-y-3">
      {Array.from({ length: 4 }, (_, index) => (
        <div key={index} className="grid min-h-24 grid-cols-2 gap-3 rounded-xl border border-silver bg-white p-4 md:min-h-20 md:grid-cols-5">
          <div className="space-y-2"><div className="h-4 w-32 animate-pulse rounded bg-slate-100" /><div className="h-3 w-24 animate-pulse rounded bg-slate-100" /></div>
          <div className="hidden h-4 w-36 animate-pulse rounded bg-slate-100 md:block" />
          <div className="h-4 w-20 animate-pulse rounded bg-slate-100" />
          <div className="h-7 w-24 animate-pulse rounded-full bg-slate-100" />
          <div className="h-7 w-24 animate-pulse rounded-full bg-slate-100" />
        </div>
      ))}
    </div>
  )
}

function FullDetailsDrawer({
  order,
  onClose,
}: {
  order: AdminOrder
  onClose: () => void
}) {
  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [onClose])

  const addressLines = [
    getAddressValue(order.shipping_address, 'line1'),
    getAddressValue(order.shipping_address, 'line2'),
    [
      getAddressValue(order.shipping_address, 'city'),
      getAddressValue(order.shipping_address, 'state'),
      getAddressValue(order.shipping_address, 'pincode'),
    ].filter(Boolean).join(', '),
  ].filter(Boolean)

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        aria-label="Close order details"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-slate-950/40"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="order-details-title"
        className="relative flex h-full w-full max-w-xl flex-col overflow-y-auto bg-white shadow-2xl"
      >
        <header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-silver bg-white px-5 py-4 sm:px-7">
          <div className="min-w-0">
            <p className="text-xs font-medium text-green-secondary">Full order details</p>
            <h2 id="order-details-title" className="mt-1 break-all text-lg font-bold text-navy-dark">
              #{order.order_number}
            </h2>
          </div>
          <button
            type="button"
            autoFocus
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-green-secondary transition hover:bg-light-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary"
            aria-label="Close details"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </header>

        <div className="space-y-6 p-5 sm:p-7">
          <section>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <StatusBadge status={order.fulfillment_status} />
            </div>
            <p className="mt-3 flex items-center gap-2 text-sm text-green-secondary">
              <CalendarDays size={15} aria-hidden="true" />
              Placed {formatOrderDate(order.created_at)}
            </p>
          </section>

          <section className="rounded-xl border border-silver p-4">
            <h3 className="text-sm font-semibold text-navy-dark">Customer</h3>
            <p className="mt-2 break-words font-medium text-navy-dark">{order.customer_name}</p>
            <a href={`tel:${order.customer_phone}`} className="mt-2 flex items-center gap-2 break-all text-sm text-green-secondary hover:text-green-primary">
              <Phone size={15} className="shrink-0" aria-hidden="true" />{order.customer_phone}
            </a>
            <a href={`mailto:${order.customer_email}`} className="mt-2 flex items-center gap-2 break-all text-sm text-green-secondary hover:text-green-primary">
              <Mail size={15} className="shrink-0" aria-hidden="true" />{order.customer_email}
            </a>
          </section>

          <section className="rounded-xl border border-silver p-4">
            <h3 className="text-sm font-semibold text-navy-dark">Ship to</h3>
            {getAddressValue(order.shipping_address, 'name') &&
              getAddressValue(order.shipping_address, 'name') !== order.customer_name && (
                <p className="mt-2 break-words font-medium text-navy-dark">
                  {getAddressValue(order.shipping_address, 'name')}
                </p>
              )}
            <p className="mt-1 break-words text-sm leading-6 text-green-secondary">
              {addressLines.length ? addressLines.join(', ') : 'No delivery address provided'}
            </p>
            {order.tracking_number && (
              <div className="mt-4 border-t border-silver pt-3 text-sm text-green-secondary">
                <p className="font-medium text-navy-dark">{order.courier_name || 'Courier'} · {order.tracking_number}</p>
                {order.shipped_at && <p className="mt-1">Shipped {formatOrderDate(order.shipped_at)}</p>}
                {order.estimated_delivery_at && <p>Estimated delivery {order.estimated_delivery_at}</p>}
                {order.tracking_url && <a className="mt-1 inline-block break-all text-green-primary underline" href={order.tracking_url} target="_blank" rel="noopener noreferrer">Track shipment</a>}
              </div>
            )}
          </section>

          <section>
            <h3 className="text-sm font-semibold text-navy-dark">Items ({order.order_items.length})</h3>
            <div className="mt-3 divide-y divide-silver rounded-xl border border-silver">
              {order.order_items.length ? order.order_items.map((item, index) => {
                const productName = item.product_name?.trim() || 'Product name unavailable'
                return (
                  <div key={`${order.id}-detail-${index}`} className="flex items-start justify-between gap-4 p-4">
                    <div className="min-w-0">
                      <p className="break-words text-sm font-medium text-navy-dark">{productName}</p>
                      {item.variant_name && item.variant_name !== productName && (
                        <p className="mt-1 break-words text-xs text-green-secondary">{item.variant_name}</p>
                      )}
                      <p className="mt-1 text-xs text-green-secondary">
                        {item.quantity} × {formatPrice(Number(item.unit_price))}
                      </p>
                    </div>
                    <p className="shrink-0 text-sm font-semibold text-navy-dark">
                      {formatPrice(Number(item.total_price))}
                    </p>
                  </div>
                )
              }) : (
                <p className="p-4 text-sm text-green-secondary">Product line items are not available.</p>
              )}
            </div>
          </section>

          <section className="rounded-xl border border-silver p-4">
            <h3 className="text-sm font-semibold text-navy-dark">Payment summary</h3>
            <p className="mt-2 text-sm text-green-secondary">
              {order.payment_method === 'cod' ? 'Cash on delivery' : 'Online payment'}
            </p>
            <PaymentBadge order={order} />
            {order.payment_created_at && (
              <p className="mt-2 text-xs text-green-secondary">
                Payment record created {formatOrderDate(order.payment_created_at)}
              </p>
            )}
            <dl className="mt-4 space-y-2 border-t border-silver pt-4 text-sm">
              <div className="flex justify-between gap-4 text-green-secondary">
                <dt>Subtotal</dt><dd>{formatPrice(Number(order.subtotal))}</dd>
              </div>
              {Number(order.discount) > 0 && (
                <div className="flex justify-between gap-4 text-green-secondary">
                  <dt>Discount</dt><dd>−{formatPrice(Number(order.discount))}</dd>
                </div>
              )}
              <div className="flex justify-between gap-4 text-green-secondary">
                <dt>Shipping</dt><dd>{Number(order.shipping) ? formatPrice(Number(order.shipping)) : 'Free'}</dd>
              </div>
              <div className="flex justify-between gap-4 border-t border-silver pt-2 font-semibold text-navy-dark">
                <dt>Total</dt><dd>{formatPrice(Number(order.total))}</dd>
              </div>
            </dl>
          </section>

          {order.notes && (
            <section className="rounded-xl border border-silver p-4">
              <h3 className="text-sm font-semibold text-navy-dark">Customer note</h3>
              <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-green-secondary">{order.notes}</p>
            </section>
          )}

          <section className="rounded-xl border border-silver p-4">
            <h3 className="text-sm font-semibold text-navy-dark">Invoice</h3>
            <p className="mb-3 mt-1 text-xs text-green-secondary">Invoices are issued once per order and cannot be edited or deleted.</p>
            <OrderInvoiceButton orderId={order.id} orderNumber={order.order_number} fulfillmentStatus={order.fulfillment_status} />
          </section>
          <section className="rounded-xl border border-silver p-4">
            <h3 className="text-sm font-semibold text-navy-dark">Refund</h3>
            <p className="mb-3 mt-1 text-xs text-green-secondary">Create a full or partial refund request for this invoiced order.</p>
            <OrderRefundAction orderId={order.id} orderNumber={order.order_number} orderTotal={Number(order.total)} />
          </section>
        </div>
      </aside>
    </div>
  )
}

export default function OrdersLiveView({
  initialOrders,
  filters,
  loadError,
  paymentLoadError,
  productLoadError,
}: {
  initialOrders: AdminOrder[]
  filters: OrderExportFilters
  loadError: string | null
  paymentLoadError: string | null
  productLoadError: string | null
}) {
  const [orders, setOrders] = useInitialRows(initialOrders)
  const [search, setSearch] = useState(filters.search)
  const [activeStatus, setActiveStatus] = useState<StatusTab>(
    STATUS_TABS.some((tab) => tab.value === filters.status)
      ? filters.status as StatusTab
      : 'all'
  )
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null)
  const [detailsOrderId, setDetailsOrderId] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null)
  const [shippingOrderId, setShippingOrderId] = useState<string | null>(null)
  const [actionFeedback, setActionFeedback] = useState<{ orderId: string; message: string; error: boolean } | null>(null)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const shouldReduceMotion = useReducedMotion()
  const updateOrder = useCallback((order: AdminOrder | null, orderId: string) => {
    setOrders((current) => {
      const currentOrder = current.find((existing) => existing.id === orderId)
      if (!order || !matchesDateFilters(order, filters)) {
        return current.filter((existing) => existing.id !== orderId)
      }

      const nextOrder: AdminOrder = {
        ...order,
        order_items: order.order_items.map((item) => {
          const previousItem = currentOrder?.order_items.find((existing) =>
            existing.variant_id === item.variant_id && existing.variant_name === item.variant_name
          )
          return {
            ...item,
            product_name: item.product_name?.trim() || previousItem?.product_name || null,
          }
        }),
        payment_status: currentOrder?.payment_status === 'refunded'
          ? 'refunded'
          : order.status === 'paid'
            ? 'paid'
            : order.status === 'failed'
              ? 'failed'
              : currentOrder?.payment_status ?? order.payment_status,
        payment_created_at: order.payment_created_at ?? currentOrder?.payment_created_at ?? null,
      }
      const existingIndex = current.findIndex((existing) => existing.id === nextOrder.id)
      if (existingIndex >= 0) {
        const next = [...current]
        next[existingIndex] = nextOrder
        return next
      }
      return [nextOrder, ...current].slice(0, ORDER_FETCH_LIMIT)
    })
  }, [filters, setOrders])

  const refetchOrders = useCallback(async () => {
    setIsRefreshing(true)
    try {
      const supabase = createClient()
      let query = supabase
        .from('orders')
        .select(ORDER_SELECT)
        .order('created_at', { ascending: false })
      const dateBounds = getOrderExportDateBounds(filters)
      if (dateBounds.fromInclusive) query = query.gte('created_at', dateBounds.fromInclusive)
      if (dateBounds.toExclusive) query = query.lt('created_at', dateBounds.toExclusive)

      const { data, error } = await query.limit(ORDER_FETCH_LIMIT)
      if (error) throw error
      setOrders((current) => (data ?? []).map((order) => {
        const typedOrder = order as unknown as Omit<AdminOrder, 'payment_status' | 'payment_created_at'>
        const previous = current.find((existing) => existing.id === typedOrder.id)
        return {
          ...typedOrder,
          order_items: typedOrder.order_items.map((item) => {
            const previousItem = previous?.order_items.find((existing) =>
              existing.variant_id === item.variant_id && existing.variant_name === item.variant_name
            )
            return {
              ...item,
              product_name: item.product_name?.trim() || previousItem?.product_name || null,
            }
          }),
          payment_status: previous?.payment_status ?? (typedOrder.status === 'paid' || typedOrder.status === 'failed' ? typedOrder.status : null),
          payment_created_at: previous?.payment_created_at ?? null,
        }
      }))
    } finally {
      setIsRefreshing(false)
    }
  }, [filters, setOrders])

  const handleOrderChange = useCallback(async (change: AdminRealtimeChange) => {
    const id = change.event === 'DELETE' ? change.oldRecord?.id : change.record?.id
    if (typeof id !== 'string') {
      console.error('Realtime order event did not include an order ID:', change)
      return
    }

    if (change.event === 'DELETE') {
      updateOrder(null, id)
      return
    }

    const order = await fetchOrderById(id)
    updateOrder(order, id)
  }, [updateOrder])

  const handleOrderItemChange = useCallback(async (change: AdminRealtimeChange) => {
    const orderId = change.record?.order_id ?? change.oldRecord?.order_id
    if (typeof orderId !== 'string') {
      console.error('Realtime order item event did not include an order ID:', change)
      return
    }

    const order = await fetchOrderById(orderId)
    updateOrder(order, orderId)
  }, [updateOrder])

  const listeners = useMemo<AdminRealtimeListener[]>(() => [
    {
      id: 'orders-row-changes',
      source: 'postgres_changes',
      table: 'orders',
      events: ['INSERT', 'UPDATE', 'DELETE'],
      onChange: handleOrderChange,
    },
    {
      id: 'order-item-row-changes',
      source: 'postgres_changes',
      table: 'order_items',
      events: ['INSERT', 'UPDATE'],
      onChange: handleOrderItemChange,
    },
  ], [handleOrderChange, handleOrderItemChange])

  useRealtimeTable({
    channelName: 'admin:orders',
    listeners,
    onConnectionError: refetchOrders,
  })

  const filteredOrders = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase('en-IN')
    return orders.filter((order) => {
      if (activeStatus !== 'all' && order.fulfillment_status !== activeStatus) return false
      if (!normalizedSearch) return true
      return [
        order.order_number,
        order.id,
        order.customer_name,
        order.customer_phone,
      ].some((value) => value?.toLocaleLowerCase('en-IN').includes(normalizedSearch))
    })
  }, [activeStatus, orders, search])

  const statusCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const order of orders) {
      counts.set(order.fulfillment_status, (counts.get(order.fulfillment_status) ?? 0) + 1)
    }
    return counts
  }, [orders])

  const visibleOrders = filteredOrders.slice(0, page * ORDER_PAGE_SIZE)
  const selectedOrder = orders.find((order) => order.id === detailsOrderId) ?? null
  const toggleStatus = (status: StatusTab) => {
    setActiveStatus(status)
    setPage(1)
    setExpandedOrderId(null)
  }

  const advanceOrder = async (order: AdminOrder, shipment?: ShippingDetails) => {
    const action = NEXT_ACTIONS[order.fulfillment_status]
    if (!action) return
    if (action.status === 'shipped' && !shipment) {
      setShippingOrderId(order.id)
      setActionFeedback(null)
      return
    }
    setUpdatingOrderId(order.id)
    setActionFeedback(null)
    try {
      const response = await fetchAdminMutation(`/api/admin/orders/${order.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fulfillment_status: action.status, ...(shipment ?? {}) }),
      }, {
        title: action.status === 'confirmed'
          ? 'Order confirmed'
          : action.status === 'shipped' ? 'Order marked as shipped' : 'Order marked as delivered',
        description: action.status === 'shipped'
          ? `Order #${order.order_number} shipped${shipment?.courier_name ? ` with ${shipment.courier_name}` : ''}${shipment?.tracking_number ? ` (tracking ${shipment.tracking_number})` : ''}.`
          : `Order #${order.order_number} is now ${action.status}.`,
        suppressNotificationKinds: ['low_stock'],
      })
      const result = await response.json() as {
        error?: string
        fulfillment_status?: AdminOrder['fulfillment_status']
        shipment?: ShippingDetails
      }
      if (!response.ok || !result.fulfillment_status) {
        throw new Error(result.error ?? 'Could not update this order.')
      }
      const updatedStatus = result.fulfillment_status
      setOrders((current) => current.map((existing) => existing.id === order.id
        ? { ...existing, fulfillment_status: updatedStatus, ...(result.shipment ?? {}) }
        : existing))
      setShippingOrderId(null)
      setActionFeedback({ orderId: order.id, message: `Order ${updatedStatus}.`, error: false })
    } catch (error) {
      setActionFeedback({
        orderId: order.id,
        message: error instanceof Error ? error.message : 'Could not update this order.',
        error: true,
      })
    } finally {
      setUpdatingOrderId(null)
    }
  }

  const markCodOrderPaid = async (order: AdminOrder) => {
    if (!canMarkCodOrderPaid(order)) return

    const confirmed = window.confirm(
      `Confirm that ${formatPrice(Number(order.total))} was collected in cash for order #${order.order_number}? This will mark the order paid.`
    )
    if (!confirmed) return

    setUpdatingOrderId(order.id)
    setActionFeedback(null)
    try {
      const response = await fetchAdminMutation(`/api/admin/orders/${order.id}/mark-paid`, {
        method: 'POST',
      }, {
        title: 'COD payment recorded',
        description: `Order #${order.order_number} is now marked paid.`,
      })
      const result = await response.json() as { error?: string; status?: string }
      if (!response.ok || result.status !== 'paid') {
        throw new Error(result.error ?? 'Could not mark this COD order as paid.')
      }

      setOrders((current) => current.map((existing) => existing.id === order.id
        ? { ...existing, status: 'paid', payment_status: 'paid' }
        : existing))
      setActionFeedback({
        orderId: order.id,
        message: 'Cash payment recorded. Order marked paid.',
        error: false,
      })
    } catch (error) {
      setActionFeedback({
        orderId: order.id,
        message: error instanceof Error ? error.message : 'Could not mark this COD order as paid.',
        error: true,
      })
    } finally {
      setUpdatingOrderId(null)
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      <section aria-label="Order management">
        <header className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight text-navy-dark sm:text-3xl">Orders</h1>
            <p className="mt-1 text-sm text-green-secondary">
              {filteredOrders.length} {filteredOrders.length === 1 ? 'order' : 'orders'} shown
              {orders.length >= ORDER_FETCH_LIMIT ? ` · newest ${ORDER_FETCH_LIMIT}` : ''}
            </p>
          </div>
          <label className="relative block w-full sm:max-w-sm">
            <span className="sr-only">Search by order ID, name or phone</span>
            <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-green-secondary" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value)
                setPage(1)
                setExpandedOrderId(null)
              }}
              placeholder="Search by order ID, name or phone"
              className="h-11 w-full rounded-xl border border-silver bg-white pl-10 pr-4 text-sm text-navy-dark shadow-sm outline-none transition placeholder:text-slate-500 focus:border-green-primary focus:ring-2 focus:ring-green-primary/20"
            />
          </label>
        </header>

        <div
          role="tablist"
          aria-label="Filter orders by status"
          className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0"
        >
          {STATUS_TABS.map((tab) => {
            const count = tab.value === 'all' ? orders.length : statusCounts.get(tab.value) ?? 0
            const selected = activeStatus === tab.value
            return (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => toggleStatus(tab.value)}
                className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary focus-visible:ring-offset-2 ${
                  selected
                    ? 'border-green-primary/20 bg-green-primary/10 text-navy-dark'
                    : 'border-silver bg-white text-green-secondary hover:border-green-primary/40 hover:text-navy-dark'
                }`}
              >
                {tab.label}
                <span className={`text-xs ${selected ? 'text-green-primary' : 'text-slate-500'}`}>({count})</span>
              </button>
            )
          })}
        </div>

        {loadError && (
          <div role="alert" className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
            {loadError}
          </div>
        )}
        {paymentLoadError && (
          <div role="status" className="mb-4 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-sm text-amber-900">
            {paymentLoadError}
          </div>
        )}
        {productLoadError && (
          <div role="status" className="mb-4 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-sm text-amber-900">
            {productLoadError}
          </div>
        )}

        {orders.length === 0 && isRefreshing ? (
          <OrderSkeletonRows />
        ) : orders.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-silver bg-white px-5 py-14 text-center">
            <ShoppingBag size={26} className="mx-auto text-green-primary" aria-hidden="true" />
            <h2 className="mt-3 text-lg font-semibold text-navy-dark">{loadError ? 'Orders unavailable' : 'No orders yet'}</h2>
            {!loadError && <p className="mt-1 text-sm text-green-secondary">New orders will appear here.</p>}
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-silver bg-white px-5 py-14 text-center">
            <Search size={24} className="mx-auto text-green-primary" aria-hidden="true" />
            <h2 className="mt-3 text-lg font-semibold text-navy-dark">No orders match your search</h2>
            <p className="mt-1 text-sm text-green-secondary">Try another order ID, customer name or phone number.</p>
          </div>
        ) : (
          <>
            <div className="hidden grid-cols-[minmax(130px,1fr)_minmax(120px,.85fr)_minmax(190px,1.35fr)_minmax(80px,.65fr)_minmax(110px,.8fr)_minmax(110px,.8fr)_24px] gap-4 px-4 pb-2 text-xs font-medium text-slate-600 md:grid">
              <span>Order</span>
              <span>Customer</span>
              <span>Items</span>
              <span>Total</span>
              <span>Payment</span>
              <span>Status</span>
              <span aria-hidden="true" />
            </div>

            <div className="space-y-2.5">
              {visibleOrders.map((order, index) => {
                const expanded = expandedOrderId === order.id
                const action = NEXT_ACTIONS[order.fulfillment_status]
                const canMarkCodPaid = canMarkCodOrderPaid(order)
                const destination = [
                  getAddressValue(order.shipping_address, 'city'),
                  getAddressValue(order.shipping_address, 'state'),
                  getAddressValue(order.shipping_address, 'pincode'),
                ].filter(Boolean).join(', ')
                const shippingPhone = getAddressValue(order.shipping_address, 'phone') || order.customer_phone

                return (
                  <motion.article
                    layout
                    key={order.id}
                    transition={{ layout: { duration: shouldReduceMotion ? 0 : 0.18 } }}
                    className="overflow-hidden rounded-xl border border-silver bg-white shadow-sm transition-shadow hover:shadow-md"
                  >
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-controls={`order-expanded-${order.id}`}
                      onClick={() => {
                        setExpandedOrderId(expanded ? null : order.id)
                        setActionFeedback(null)
                      }}
                      className="w-full rounded-xl p-4 text-left outline-none transition hover:bg-slate-50/70 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-green-primary sm:px-5"
                    >
                      <span className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 md:grid-cols-[minmax(130px,1fr)_minmax(120px,.85fr)_minmax(190px,1.35fr)_minmax(80px,.65fr)_minmax(110px,.8fr)_minmax(110px,.8fr)_24px] md:gap-4">
                        <span className="col-start-1 row-start-1 min-w-0">
                          <span className="mb-1 block text-[10px] font-medium tabular-nums text-slate-500">Record {index + 1} of {filteredOrders.length}</span>
                          <span className="block truncate text-sm font-semibold text-navy-dark">#{order.order_number}</span>
                          <span className="mt-1 hidden text-xs text-slate-600 md:block">{formatOrderDate(order.created_at)}</span>
                          {order.tracking_number && (
                            <span className="mt-1 hidden items-center gap-1 truncate text-xs text-green-secondary md:flex">
                              <Truck aria-hidden="true" size={12} />
                              {order.courier_name ? `${order.courier_name}: ` : ''}{order.tracking_number}
                            </span>
                          )}
                        </span>
                        <span className="col-start-2 row-start-1 text-right text-sm font-bold text-navy-dark md:col-start-4 md:text-left">
                          {formatPrice(Number(order.total))}
                        </span>
                        <span className="col-start-1 row-start-2 min-w-0 truncate text-sm text-navy-dark md:col-start-2 md:row-start-1">
                          {order.customer_name}
                        </span>
                        <span className="col-start-2 row-start-2 text-right text-xs text-slate-600 md:hidden">
                          {formatOrderDate(order.created_at)}
                        </span>
                        <span
                          title={getOrderItemsPreview(order.order_items)}
                          className="col-span-2 row-start-3 break-words text-left text-xs leading-5 text-green-secondary md:col-span-1 md:col-start-3 md:row-start-1 md:text-sm"
                        >
                          {getOrderItemsPreview(order.order_items)}
                        </span>
                        <span className="col-start-1 row-start-4 md:col-start-5 md:row-start-1">
                          <PaymentBadge order={order} />
                        </span>
                        <span className="col-start-2 row-start-4 flex items-center gap-2 justify-self-end md:col-start-6 md:row-start-1 md:justify-self-start">
                          <StatusBadge status={order.fulfillment_status} />
                          <span className="text-slate-500 md:hidden">
                            {expanded ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}
                          </span>
                        </span>
                        <span className="hidden justify-end text-slate-500 md:col-start-7 md:row-start-1 md:flex">
                          {expanded ? <ChevronDown size={18} aria-hidden="true" /> : <ChevronRight size={18} aria-hidden="true" />}
                        </span>
                      </span>
                    </button>

                    <AnimatePresence initial={false}>
                      {expanded && (
                        <motion.div
                          id={`order-expanded-${order.id}`}
                          key="expanded"
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: shouldReduceMotion ? 0 : 0.2 }}
                          className="overflow-hidden"
                        >
                          <div className="border-t border-silver bg-slate-50/60 px-4 py-4 sm:px-5">
                            <div className="grid gap-5 md:grid-cols-3">
                              <section className="min-w-0">
                                <h3 className="text-xs font-semibold text-slate-700">Items</h3>
                                {order.order_items.length ? (
                                  <ul className="mt-2 space-y-2">
                                    {order.order_items.map((item, index) => {
                                      const name = item.product_name?.trim() || 'Product name unavailable'
                                      return (
                                        <li key={`${order.id}-item-${index}`} className="text-sm text-navy-dark">
                                          <span className="break-words font-medium">{name}</span>
                                          {item.variant_name && item.variant_name !== name && (
                                            <span className="block break-words text-xs text-green-secondary">{item.variant_name}</span>
                                          )}
                                          <span className="ml-1 whitespace-nowrap text-xs text-green-secondary">× {item.quantity}</span>
                                        </li>
                                      )
                                    })}
                                  </ul>
                                ) : (
                                  <p className="mt-2 text-sm text-green-secondary">Items unavailable.</p>
                                )}
                              </section>

                              <section className="min-w-0">
                                <h3 className="text-xs font-semibold text-slate-700">Ship to</h3>
                                <p className="mt-2 flex items-start gap-2 text-sm leading-5 text-navy-dark">
                                  <MapPin size={15} className="mt-0.5 shrink-0 text-green-primary" aria-hidden="true" />
                                  <span className="break-words">{destination || 'Address unavailable'}</span>
                                </p>
                                <p className="mt-2 flex items-center gap-2 text-sm text-green-secondary">
                                  <Phone size={14} className="shrink-0" aria-hidden="true" />
                                  <a href={`tel:${shippingPhone}`} className="break-all hover:text-green-primary" onClick={(event) => event.stopPropagation()}>
                                    {shippingPhone || 'Phone unavailable'}
                                  </a>
                                </p>
                              </section>

                              <section className="flex min-w-0 flex-col items-start gap-3 md:items-end">
                                {action ? (
                                  <button
                                    type="button"
                                    onClick={() => advanceOrder(order)}
                                    disabled={updatingOrderId === order.id}
                                    className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-green-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-green-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-70 md:w-auto"
                                  >
                                    {updatingOrderId === order.id
                                      ? <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                                      : <ArrowRight size={15} aria-hidden="true" />}
                                    {updatingOrderId === order.id ? 'Updating…' : action.label}
                                  </button>
                                ) : (
                                  <span className="text-sm text-green-secondary">No further status action</span>
                                )}
                                {canMarkCodPaid && (
                                  <button
                                    type="button"
                                    onClick={() => markCodOrderPaid(order)}
                                    disabled={updatingOrderId === order.id}
                                    className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#CBD7CE] bg-white px-4 py-2 text-sm font-semibold text-[#1F4D3A] transition hover:bg-[#F3F7F4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-70 md:w-auto"
                                  >
                                    {updatingOrderId === order.id
                                      ? <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                                      : <Banknote size={15} aria-hidden="true" />}
                                    {updatingOrderId === order.id ? 'Recording payment…' : 'Mark paid'}
                                  </button>
                                )}
                                {shippingOrderId === order.id && (
                                  <ShippingForm
                                    saving={updatingOrderId === order.id}
                                    onCancel={() => setShippingOrderId(null)}
                                    onSubmit={(details) => advanceOrder(order, details)}
                                  />
                                )}
                                <button
                                  type="button"
                                  onClick={() => setDetailsOrderId(order.id)}
                                  className="inline-flex min-h-10 w-full items-center justify-center rounded-lg border border-silver bg-white px-4 py-2 text-sm font-medium text-navy-dark transition hover:border-green-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary md:w-auto"
                                >
                                  Full details
                                </button>
                                <OrderInvoiceButton orderId={order.id} orderNumber={order.order_number} fulfillmentStatus={order.fulfillment_status} />
                                <OrderRefundAction orderId={order.id} orderNumber={order.order_number} orderTotal={Number(order.total)} />
                                {actionFeedback?.orderId === order.id && (
                                  <p
                                    role={actionFeedback.error ? 'alert' : 'status'}
                                    className={`text-sm ${actionFeedback.error ? 'text-red-700' : 'text-green-800'}`}
                                  >
                                    {actionFeedback.message}
                                  </p>
                                )}
                              </section>
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.article>
                )
              })}
            </div>

            {isRefreshing && <div className="mt-3"><OrderSkeletonRows /></div>}
            {visibleOrders.length < filteredOrders.length && (
              <div className="flex justify-center pt-4">
                <button
                  type="button"
                  onClick={() => setPage((current) => current + 1)}
                  className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-silver bg-white px-4 py-2 text-sm font-semibold text-navy-dark transition hover:border-green-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary"
                >
                  Load 20 more
                  <ChevronDown size={16} aria-hidden="true" />
                </button>
              </div>
            )}
          </>
        )}
      </section>

      {selectedOrder && <FullDetailsDrawer order={selectedOrder} onClose={() => setDetailsOrderId(null)} />}
    </MotionConfig>
  )
}
