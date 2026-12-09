'use client'

import dynamic from 'next/dynamic'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  Activity,
  Building2,
  CalendarDays,
  CircleDollarSign,
  MapPin,
  Package,
  RefreshCw,
  ShoppingBag,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { formatPrice } from '@/lib/utils/helpers'
import {
  normalizeSalesMapState,
  type SalesMapOrder,
  type SalesMapOrderType,
  type SalesMapPeriod,
} from '@/lib/admin/sales-map'
import type { AdminRole } from '@/lib/admin/authorization'
import { createClient } from '@/lib/supabase/client'

const IndiaSalesMap = dynamic(() => import('@/components/admin/SalesMapSvg'), {
  ssr: false,
  loading: () => (
    <div role="status" aria-label="Loading India map" className="flex h-[420px] animate-pulse items-center justify-center rounded-xl bg-[#F3F7F4] text-sm text-slate-500 motion-reduce:animate-none sm:h-[520px]">
      Loading India map…
    </div>
  ),
})

type SalesMapMetric = 'orders' | 'revenue' | 'units'
type SalesMapView = 'pulses' | 'heatmap'
type DemoCity = {
  city: string
  state: string
  lat: number
  lng: number
}

const demoCities: DemoCity[] = [
  { city: 'Delhi', state: 'Delhi', lat: 28.6139, lng: 77.209 },
  { city: 'Mumbai', state: 'Maharashtra', lat: 19.076, lng: 72.8777 },
  { city: 'Pune', state: 'Maharashtra', lat: 18.5204, lng: 73.8567 },
  { city: 'Nagpur', state: 'Maharashtra', lat: 21.1458, lng: 79.0882 },
  { city: 'Bengaluru', state: 'Karnataka', lat: 12.9716, lng: 77.5946 },
  { city: 'Mysuru', state: 'Karnataka', lat: 12.2958, lng: 76.6394 },
  { city: 'Chennai', state: 'Tamil Nadu', lat: 13.0827, lng: 80.2707 },
  { city: 'Salem', state: 'Tamil Nadu', lat: 11.6643, lng: 78.146 },
  { city: 'Coimbatore', state: 'Tamil Nadu', lat: 11.0168, lng: 76.9558 },
  { city: 'Hyderabad', state: 'Telangana', lat: 17.385, lng: 78.4867 },
  { city: 'Kochi', state: 'Kerala', lat: 9.9312, lng: 76.2673 },
  { city: 'Thiruvananthapuram', state: 'Kerala', lat: 8.5241, lng: 76.9366 },
  { city: 'Ahmedabad', state: 'Gujarat', lat: 23.0225, lng: 72.5714 },
  { city: 'Surat', state: 'Gujarat', lat: 21.1702, lng: 72.8311 },
  { city: 'Jaipur', state: 'Rajasthan', lat: 26.9124, lng: 75.7873 },
  { city: 'Jodhpur', state: 'Rajasthan', lat: 26.2389, lng: 73.0243 },
  { city: 'Kolkata', state: 'West Bengal', lat: 22.5726, lng: 88.3639 },
  { city: 'Siliguri', state: 'West Bengal', lat: 26.7271, lng: 88.3953 },
  { city: 'Lucknow', state: 'Uttar Pradesh', lat: 26.8467, lng: 80.9462 },
  { city: 'Varanasi', state: 'Uttar Pradesh', lat: 25.3176, lng: 82.9739 },
  { city: 'Agra', state: 'Uttar Pradesh', lat: 27.1767, lng: 78.0081 },
  { city: 'Patna', state: 'Bihar', lat: 25.5941, lng: 85.1376 },
  { city: 'Ranchi', state: 'Jharkhand', lat: 23.3441, lng: 85.3096 },
  { city: 'Bhubaneswar', state: 'Odisha', lat: 20.2961, lng: 85.8245 },
  { city: 'Raipur', state: 'Chhattisgarh', lat: 21.2514, lng: 81.6296 },
  { city: 'Bhopal', state: 'Madhya Pradesh', lat: 23.2599, lng: 77.4126 },
  { city: 'Indore', state: 'Madhya Pradesh', lat: 22.7196, lng: 75.8577 },
  { city: 'Chandigarh', state: 'Chandigarh', lat: 30.7333, lng: 76.7794 },
  { city: 'Dehradun', state: 'Uttarakhand', lat: 30.3165, lng: 78.0322 },
  { city: 'Shimla', state: 'Himachal Pradesh', lat: 31.1048, lng: 77.1734 },
  { city: 'Srinagar', state: 'Jammu and Kashmir', lat: 34.0837, lng: 74.7973 },
  { city: 'Leh', state: 'Ladakh', lat: 34.1526, lng: 77.5771 },
  { city: 'Guwahati', state: 'Assam', lat: 26.1445, lng: 91.7362 },
  { city: 'Shillong', state: 'Meghalaya', lat: 25.5788, lng: 91.8933 },
  { city: 'Imphal', state: 'Manipur', lat: 24.817, lng: 93.9368 },
  { city: 'Aizawl', state: 'Mizoram', lat: 23.7271, lng: 92.7176 },
  { city: 'Gangtok', state: 'Sikkim', lat: 27.3389, lng: 88.6065 },
  { city: 'Panaji', state: 'Goa', lat: 15.4909, lng: 73.8278 },
  { city: 'Port Blair', state: 'Andaman and Nicobar Islands', lat: 11.6234, lng: 92.7265 },
  { city: 'Itanagar', state: 'Arunachal Pradesh', lat: 27.0844, lng: 93.6053 },
]

const periodOptions: { value: SalesMapPeriod; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: 'all', label: 'All time' },
]

const chipClass = 'shrink-0 rounded-full border px-3 py-2 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52] sm:px-4'

function isSalesMapOrder(value: unknown): value is SalesMapOrder {
  if (!value || typeof value !== 'object') return false
  const order = value as Record<string, unknown>
  return typeof order.id === 'string'
    && typeof order.created_at === 'string'
    && typeof order.units === 'number'
    && (order.city === null || typeof order.city === 'string')
    && (order.state === null || typeof order.state === 'string')
    && (order.lat === null || typeof order.lat === 'number')
    && (order.lng === null || typeof order.lng === 'number')
    && (order.order_type === 'B2B' || order.order_type === 'B2C')
    && (order.total_amount === undefined || typeof order.total_amount === 'number')
}

function getErrorMessage(value: unknown) {
  return value instanceof Error ? value.message : 'Could not load sales map data.'
}

function formatAge(createdAt: string, now: number) {
  const minutes = Math.max(0, Math.floor((now - new Date(createdAt).getTime()) / 60_000))
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} hr ago`
  return `${Math.floor(hours / 24)} days ago`
}

function formatCount(value: number) {
  return value.toLocaleString('en-IN')
}

function periodDescription(period: SalesMapPeriod) {
  return periodOptions.find((option) => option.value === period)?.label ?? '7 days'
}

function SummaryCard({
  label,
  value,
  icon: Icon,
  accent,
}: {
  label: string
  value: string
  icon: typeof ShoppingBag
  accent: string
}) {
  return (
    <article className="min-w-0 rounded-2xl border border-[#E2E9E4] bg-white p-3.5 shadow-[0_2px_12px_rgba(20,50,35,0.04)] sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-xs font-medium text-slate-500">{label}</p>
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${accent}`}>
          <Icon aria-hidden="true" size={16} />
        </span>
      </div>
      <p className="mt-2 truncate text-xl font-semibold tabular-nums text-[#183628] sm:text-2xl">{value}</p>
    </article>
  )
}

function RankingList({
  title,
  entries,
  metric,
  canViewRevenue,
}: {
  title: string
  entries: { name: string; orders: number; units: number; revenue: number }[]
  metric: SalesMapMetric
  canViewRevenue: boolean
}) {
  const getValue = (entry: typeof entries[number]) => metric === 'revenue' ? entry.revenue : metric === 'units' ? entry.units : entry.orders
  const maxValue = Math.max(...entries.map(getValue), 1)

  return (
    <section>
      <h3 className="text-sm font-semibold text-[#183628]">{title}</h3>
      {entries.length === 0 ? (
        <p className="mt-3 text-xs text-slate-500">No mapped sales in this period.</p>
      ) : (
        <ol className="mt-3 space-y-3">
          {entries.map((entry) => {
            const value = getValue(entry)
            return (
              <li key={entry.name}>
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="min-w-0 truncate font-medium text-slate-700">{entry.name}</span>
                  <span className="shrink-0 tabular-nums text-slate-500">
                    {metric === 'revenue' && canViewRevenue ? formatPrice(value) : `${formatCount(value)} ${metric === 'units' ? 'units' : 'orders'}`}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#ECF1ED]">
                  <div className="h-full rounded-full bg-[#2F6B52]" style={{ width: `${Math.max(4, (value / maxValue) * 100)}%` }} />
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}

export default function SalesMapDashboard({ role }: { role: AdminRole }) {
  const canViewRevenue = role === 'owner'
  const prefersReducedMotion = useReducedMotion()
  const supabase = useMemo(() => createClient(), [])
  const pulseTimeoutsRef = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  const [period, setPeriod] = useState<SalesMapPeriod>('7d')
  const [metric, setMetric] = useState<SalesMapMetric>('orders')
  const [mapView, setMapView] = useState<SalesMapView>('pulses')
  const [orderType, setOrderType] = useState<'all' | SalesMapOrderType>('all')
  const [orders, setOrders] = useState<SalesMapOrder[]>([])
  const realtimeRevisionRef = useRef(0)
  const realtimeRemovedIdsRef = useRef(new Set<string>())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [connected, setConnected] = useState(false)
  const [demoMode, setDemoMode] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const [pulseOrderIds, setPulseOrderIds] = useState<Set<string>>(() => new Set())

  const loadOrders = useCallback(async (selectedPeriod: SalesMapPeriod, orderId?: string) => {
    const params = new URLSearchParams({ period: selectedPeriod })
    if (orderId) params.set('orderId', orderId)
    const response = await fetch(`/api/admin/sales-map?${params.toString()}`, { cache: 'no-store' })
    const payload = await response.json() as { error?: string; orders?: unknown }
    if (!response.ok) throw new Error(payload.error ?? 'Could not load sales map data.')
    if (!Array.isArray(payload.orders) || !payload.orders.every(isSalesMapOrder)) {
      throw new Error('The sales map response was not in the expected format.')
    }
    return payload.orders
  }, [])

  const mergeOrders = useCallback((incoming: SalesMapOrder[]) => {
    setOrders((current) => {
      const byId = new Map(current.map((order) => [order.id, order]))
      for (const order of incoming) byId.set(order.id, order)
      return [...byId.values()].sort((left, right) =>
        new Date(right.created_at).getTime() - new Date(left.created_at).getTime()
      )
    })
  }, [])

  useEffect(() => {
    let active = true
    let channel: ReturnType<typeof supabase.channel> | null = null
    let retryTimer: ReturnType<typeof setTimeout> | null = null
    let retryAttempt = 0
    const fetchForPeriod = async (orderId?: string, showLoading = false): Promise<SalesMapOrder[]> => {
      if (showLoading) setLoading(true)
      const revisionAtStart = realtimeRevisionRef.current
      try {
        const incoming = await loadOrders(period, orderId)
        if (!active) return []
        if (orderId) mergeOrders(incoming)
        else {
          setOrders((current) => {
            if (revisionAtStart !== realtimeRevisionRef.current) {
              const byId = new Map(current.map((order) => [order.id, order]))
              for (const order of incoming) {
                if (!realtimeRemovedIdsRef.current.has(order.id)) byId.set(order.id, order)
              }
              return [...byId.values()].sort((left, right) =>
                new Date(right.created_at).getTime() - new Date(left.created_at).getTime()
              )
            }
            return incoming
          })
        }
        setError(null)
        return incoming
      } catch (loadError) {
        if (!active) return []
        console.error('Sales map refresh failed:', loadError)
        setError(getErrorMessage(loadError))
        return []
      } finally {
        if (active && showLoading) setLoading(false)
      }
    }

    const scheduleReconnect = (reason?: unknown) => {
      if (!active || retryTimer) return
      setConnected(false)
      if (reason) console.error('Sales map Realtime connection lost; reconnecting.', reason)
      const currentChannel = channel
      channel = null
      if (currentChannel) void supabase.removeChannel(currentChannel)
      const delay = Math.min(30_000, 1_000 * (2 ** retryAttempt))
      retryAttempt += 1
      retryTimer = setTimeout(() => {
        retryTimer = null
        void connect()
      }, delay)
    }

    const onPaidOrder = (payload: Record<string, unknown>) => {
      const id = payload.id
      if (typeof id !== 'string') {
        console.error('Sales map Realtime event did not include an order ID:', payload)
        return
      }
      realtimeRemovedIdsRef.current.delete(id)
      realtimeRevisionRef.current += 1
      void fetchForPeriod(id).then((incoming) => {
        if (!active || !incoming.some((order) => order.id === id)) return
        setNow(Date.now())
        const existingTimer = pulseTimeoutsRef.current.get(id)
        if (existingTimer) clearTimeout(existingTimer)
        setPulseOrderIds((current) => new Set(current).add(id))
        const timer = setTimeout(() => {
          pulseTimeoutsRef.current.delete(id)
          setPulseOrderIds((current) => {
            const next = new Set(current)
            next.delete(id)
            return next
          })
        }, 4_000)
        pulseTimeoutsRef.current.set(id, timer)
      })
    }

    const onRemovedOrder = (payload: Record<string, unknown>) => {
      const id = payload.id
      if (typeof id !== 'string') {
        console.error('Sales map Realtime removal event did not include an order ID:', payload)
        return
      }
      realtimeRemovedIdsRef.current.add(id)
      realtimeRevisionRef.current += 1
      setOrders((current) => current.filter((order) => order.id !== id))
      const timer = pulseTimeoutsRef.current.get(id)
      if (timer) clearTimeout(timer)
      pulseTimeoutsRef.current.delete(id)
      setPulseOrderIds((current) => {
        const next = new Set(current)
        next.delete(id)
        return next
      })
    }

    const connect = async () => {
      try {
        await supabase.realtime.setAuth()
        if (!active) return
        channel = supabase
          .channel('admin:sales-map', { config: { private: true } })
          .on('broadcast', { event: 'paid_order' }, ({ payload }) => {
            if (payload && typeof payload === 'object') onPaidOrder(payload as Record<string, unknown>)
          })
          .on('broadcast', { event: 'order_removed' }, ({ payload }) => {
            if (payload && typeof payload === 'object') onRemovedOrder(payload as Record<string, unknown>)
          })
          .subscribe((status, subscriptionError) => {
            if (!active) return
            if (status === 'SUBSCRIBED') {
              retryAttempt = 0
              setConnected(true)
              void fetchForPeriod()
              return
            }
            if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
              scheduleReconnect(subscriptionError ?? new Error(`Realtime channel status: ${status}`))
            }
          })
      } catch (connectionError) {
        scheduleReconnect(connectionError)
      }
    }

    void fetchForPeriod(undefined, true)
    void connect()

    return () => {
      active = false
      if (retryTimer) clearTimeout(retryTimer)
      if (channel) void supabase.removeChannel(channel)
    }
  }, [loadOrders, mergeOrders, period, supabase])

  useEffect(() => () => {
    for (const timer of pulseTimeoutsRef.current.values()) clearTimeout(timer)
    pulseTimeoutsRef.current.clear()
  }, [])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  const demoOrders = useMemo<SalesMapOrder[]>(() => {
    if (!demoMode || process.env.NODE_ENV !== 'development') return []
    return demoCities.map((location, index) => ({
      id: `demo-order-${index}`,
      created_at: new Date(now - index * 6 * 60_000).toISOString(),
      city: location.city,
      district: null,
      state: location.state,
      lat: location.lat,
      lng: location.lng,
      ...(canViewRevenue ? { total_amount: 1_490 + index * 125 } : {}),
      units: (index % 3) + 1,
      order_type: index % 2 === 0 ? 'B2C' : 'B2B',
      products: `${(index % 3) + 1} SleepNest`,
    }))
  }, [canViewRevenue, demoMode, now])

  const visibleOrders = useMemo(() => {
    const combined = demoOrders.length ? [...orders, ...demoOrders] : orders
    return orderType === 'all' ? combined : combined.filter((order) => order.order_type === orderType)
  }, [demoOrders, orderType, orders])

  const mappedOrders = useMemo(
    () => visibleOrders.filter((order) => order.lat !== null && order.lng !== null && order.state),
    [visibleOrders]
  )
  const unmappedOrders = visibleOrders.length - mappedOrders.length
  const statesReached = useMemo(
    () => new Set(mappedOrders.map((order) => normalizeSalesMapState(order.state))).size,
    [mappedOrders]
  )
  const citiesReached = useMemo(
    () => new Set(mappedOrders.map((order) => order.city?.trim().toLocaleLowerCase('en-IN')).filter(Boolean)).size,
    [mappedOrders]
  )
  const totalRevenue = visibleOrders.reduce((sum, order) => sum + (order.total_amount ?? 0), 0)
  const totalUnits = visibleOrders.reduce((sum, order) => sum + order.units, 0)

  const stateRankings = useMemo(() => {
    const totals = new Map<string, { name: string; orders: number; units: number; revenue: number }>()
    for (const order of mappedOrders) {
      const key = normalizeSalesMapState(order.state)
      const entry = totals.get(key) ?? { name: order.state ?? 'Unknown', orders: 0, units: 0, revenue: 0 }
      entry.orders += 1
      entry.units += order.units
      entry.revenue += order.total_amount ?? 0
      totals.set(key, entry)
    }
    return [...totals.values()].sort((left, right) =>
      (metric === 'revenue' ? right.revenue - left.revenue : metric === 'units' ? right.units - left.units : right.orders - left.orders)
    ).slice(0, 6)
  }, [mappedOrders, metric])

  const cityRankings = useMemo(() => {
    const totals = new Map<string, { name: string; orders: number; units: number; revenue: number }>()
    for (const order of mappedOrders) {
      if (!order.city?.trim()) continue
      const key = `${normalizeSalesMapState(order.state)}:${order.city.trim().toLocaleLowerCase('en-IN')}`
      const entry = totals.get(key) ?? { name: order.city.trim(), orders: 0, units: 0, revenue: 0 }
      entry.orders += 1
      entry.units += order.units
      entry.revenue += order.total_amount ?? 0
      totals.set(key, entry)
    }
    return [...totals.values()].sort((left, right) =>
      (metric === 'revenue' ? right.revenue - left.revenue : metric === 'units' ? right.units - left.units : right.orders - left.orders)
    ).slice(0, 6)
  }, [mappedOrders, metric])

  const liveFeed = visibleOrders.slice(0, 10)
  const demoAvailable = process.env.NODE_ENV === 'development'
  const isEmpty = !loading && visibleOrders.length === 0

  return (
    <div className="min-w-0 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <div className="mx-auto max-w-[1480px]">
        <header className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-medium text-[#2F6B52]">Reports and configuration</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#183628] sm:text-3xl">Live Sales Map of India</h1>
            <p className="mt-1 text-sm text-slate-600">See where paid orders are reaching across India.</p>
          </div>
          <div className="flex min-h-8 items-center gap-2 self-start rounded-full border border-[#D8E5DC] bg-white px-3 py-1 text-xs font-medium sm:self-auto">
            <span className={`h-2 w-2 rounded-full ${connected ? 'bg-emerald-500' : 'bg-amber-500'}`} aria-hidden="true" />
            <span className={connected ? 'text-emerald-800' : 'text-amber-800'}>{connected ? 'Live' : 'Reconnecting…'}</span>
          </div>
        </header>

        <div className="mb-5 overflow-x-auto pb-1">
          <div className="flex min-w-max items-center gap-2">
            <div className="flex items-center gap-2 pr-1 text-xs font-semibold text-slate-500">
              <CalendarDays aria-hidden="true" size={15} />
              Period
            </div>
            {periodOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={period === option.value}
                onClick={() => {
                  setLoading(true)
                  setConnected(false)
                  setOrders([])
                  setPeriod(option.value)
                }}
                className={`${chipClass} ${period === option.value ? 'border-[#1F4D3A] bg-[#1F4D3A] text-white' : 'border-[#D8E2DB] bg-white text-slate-700 hover:border-[#9DB9A6]'}`}
              >
                {option.label}
              </button>
            ))}
            <span className="ml-2 h-6 w-px bg-[#DCE5DE]" aria-hidden="true" />
            <span className="px-1 text-xs font-semibold text-slate-500">Type</span>
            {(['all', 'B2B', 'B2C'] as const).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={orderType === value}
                onClick={() => setOrderType(value)}
                className={`${chipClass} ${orderType === value ? 'border-[#1F4D3A] bg-[#1F4D3A] text-white' : 'border-[#D8E2DB] bg-white text-slate-700 hover:border-[#9DB9A6]'}`}
              >
                {value === 'all' ? 'All types' : value}
              </button>
            ))}
            {demoAvailable && (
              <label className="ml-2 flex shrink-0 cursor-pointer items-center gap-2 rounded-full border border-dashed border-amber-400 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
                <input
                  type="checkbox"
                  checked={demoMode}
                  onChange={(event) => setDemoMode(event.target.checked)}
                  className="h-4 w-4 accent-amber-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52]"
                />
                Demo data
              </label>
            )}
          </div>
        </div>

        <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-[#E2E9E4] bg-white p-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <Activity aria-hidden="true" size={15} />
            Metric
          </div>
          <div className="flex gap-2">
            {([
              { value: 'orders', label: 'Orders' },
              ...(canViewRevenue ? [{ value: 'revenue', label: 'Revenue' }] : []),
              { value: 'units', label: 'Units' },
            ] as { value: SalesMapMetric; label: string }[]).map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={metric === option.value}
                onClick={() => setMetric(option.value)}
                className={`${chipClass} ${metric === option.value ? 'border-[#1F4D3A] bg-[#1F4D3A] text-white' : 'border-[#D8E2DB] bg-white text-slate-700 hover:border-[#9DB9A6]'}`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div role="alert" className="mb-5 flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900 sm:flex-row sm:items-center sm:justify-between">
            <span>{error}</span>
            <button type="button" onClick={() => { setError(null); setLoading(true); void loadOrders(period).then(setOrders).catch((loadError: unknown) => setError(getErrorMessage(loadError))).finally(() => setLoading(false)) }} className="inline-flex items-center gap-2 self-start rounded-lg border border-rose-300 bg-white px-3 py-2 text-xs font-semibold hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 sm:self-auto">
              <RefreshCw aria-hidden="true" size={14} />
              Try again
            </button>
          </div>
        )}

        <section aria-label={`Sales summary for ${periodDescription(period)}`} className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {loading && orders.length === 0 ? (
            Array.from({ length: canViewRevenue ? 5 : 4 }, (_, index) => (
              <div key={index} aria-hidden="true" className="h-[88px] animate-pulse rounded-2xl border border-[#E2E9E4] bg-white motion-reduce:animate-none" />
            ))
          ) : (
            <>
              <SummaryCard label="Total orders" value={formatCount(visibleOrders.length)} icon={ShoppingBag} accent="bg-[#EAF2EC] text-[#1F4D3A]" />
              {canViewRevenue && <SummaryCard label="Total revenue" value={formatPrice(totalRevenue)} icon={CircleDollarSign} accent="bg-emerald-50 text-emerald-800" />}
              <SummaryCard label="States reached" value={formatCount(statesReached)} icon={MapPin} accent="bg-sky-50 text-sky-800" />
              <SummaryCard label="Cities reached" value={formatCount(citiesReached)} icon={Building2} accent="bg-violet-50 text-violet-800" />
              <SummaryCard label="Unmapped orders" value={formatCount(unmappedOrders)} icon={Package} accent="bg-amber-50 text-amber-800" />
            </>
          )}
        </section>

        {demoMode && demoAvailable && (
          <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
            Demo data is shown as a local overlay only. It is not saved or sent to the database.
          </p>
        )}

        {isEmpty && (
          <p className="mb-4 rounded-xl border border-[#D8E5DC] bg-white px-4 py-3 text-sm text-slate-600">
            No paid orders in this period yet.
          </p>
        )}

        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-4">
            <section aria-label="Sales map" className="min-w-0 overflow-hidden rounded-2xl border border-[#E2E9E4] bg-white shadow-[0_2px_12px_rgba(20,50,35,0.055)]">
              <div className="flex flex-col gap-3 border-b border-[#E8EEE9] p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div>
                  <h2 className="text-sm font-semibold text-[#183628]">Orders across India</h2>
                  <p className="mt-1 text-xs text-slate-500">{periodDescription(period)} · {metric === 'revenue' ? 'Revenue' : metric === 'units' ? 'Units sold' : 'Paid order count'}</p>
                </div>
                <div className="flex rounded-lg border border-[#D8E2DB] bg-[#F7F9F7] p-1" role="group" aria-label="Map layer">
                  {(['pulses', 'heatmap'] as const).map((view) => (
                    <button
                      key={view}
                      type="button"
                      aria-pressed={mapView === view}
                      onClick={() => setMapView(view)}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold capitalize focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52] ${mapView === view ? 'bg-[#1F4D3A] text-white shadow-sm' : 'text-slate-600 hover:text-[#183628]'}`}
                    >
                      {view}
                    </button>
                  ))}
                </div>
              </div>
              <div className="relative min-h-[420px] p-2 sm:min-h-[520px] sm:p-4">
                <IndiaSalesMap
                  orders={mappedOrders}
                  metric={metric}
                  view={mapView}
                  canViewRevenue={canViewRevenue}
                  pulseOrderIds={pulseOrderIds}
                />
              </div>
              <p className="border-t border-[#E8EEE9] px-4 py-3 text-[11px] leading-relaxed text-slate-500 sm:px-5">
                Boundary source: India Map Hub&apos;s Survey of India-matching political map (CC BY 4.0), based on DataMeet India and Natural Earth; includes Jammu &amp; Kashmir and Ladakh. Postal coordinates: GeoNames (CC BY 3.0); locations and state fallbacks are approximate.
              </p>
            </section>

            <section aria-labelledby="live-feed-heading" className="overflow-hidden rounded-2xl border border-[#E2E9E4] bg-white shadow-[0_2px_12px_rgba(20,50,35,0.055)]">
              <div className="flex items-center justify-between border-b border-[#E8EEE9] p-4">
                <div>
                  <h2 id="live-feed-heading" className="text-sm font-semibold text-[#183628]">Live feed</h2>
                  <p className="mt-1 text-xs text-slate-500">Latest paid orders</p>
                </div>
                <span className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-800">
                  <span className={`h-1.5 w-1.5 rounded-full ${connected ? 'bg-emerald-500' : 'bg-amber-500'}`} aria-hidden="true" />
                  {connected ? 'Live' : 'Reconnecting…'}
                </span>
              </div>
              {liveFeed.length === 0 ? (
                <p className="px-4 py-6 text-center text-xs text-slate-500">Paid orders will appear here.</p>
              ) : (
                <ol className="divide-y divide-[#EEF2EF]">
                  <AnimatePresence initial={false}>
                    {liveFeed.map((order) => (
                      <motion.li
                        key={order.id}
                        initial={prefersReducedMotion ? false : { opacity: 0, y: -12 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={prefersReducedMotion ? undefined : { opacity: 0, y: 8 }}
                        transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.22 }}
                        className="px-4 py-3"
                      >
                        <p className="text-xs font-medium leading-relaxed text-[#183628]">
                          {order.city?.trim() || (order.state ? `${order.state} area` : 'Unmapped location')}{order.state ? `, ${order.state}` : ''}
                          {' · '}{order.products || `${order.units} ${order.units === 1 ? 'unit' : 'units'}`}
                        </p>
                        <div className="mt-1 flex items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-500">{formatAge(order.created_at, now)}</span>
                          {canViewRevenue && order.total_amount !== undefined && (
                            <span className="text-[11px] font-semibold tabular-nums text-[#1F4D3A]">{formatPrice(order.total_amount)}</span>
                          )}
                        </div>
                      </motion.li>
                    ))}
                  </AnimatePresence>
                </ol>
              )}
            </section>
          </div>

          <aside className="space-y-4 xl:sticky xl:top-20 xl:max-h-[calc(100vh-6rem)] xl:self-start xl:overflow-y-auto">
            <section aria-labelledby="top-states-heading" className="rounded-2xl border border-[#E2E9E4] bg-white p-4 shadow-[0_2px_12px_rgba(20,50,35,0.055)] sm:p-5">
              <h2 id="top-states-heading" className="sr-only">Top states</h2>
              <RankingList title="Top states" entries={stateRankings} metric={metric} canViewRevenue={canViewRevenue} />
              <h3 className="sr-only">State sales text alternative</h3>
              <ul className="sr-only">
                {stateRankings.map((entry) => <li key={entry.name}>{entry.name}: {entry.orders} orders</li>)}
              </ul>
              <div className="my-5 border-t border-[#E8EEE9]" />
              <RankingList title="Top cities" entries={cityRankings} metric={metric} canViewRevenue={canViewRevenue} />
              <div className="mt-5 border-t border-[#E8EEE9] pt-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-slate-600">Unmapped orders</p>
                    <p className="mt-1 text-lg font-semibold tabular-nums text-amber-800">{formatCount(unmappedOrders)}</p>
                  </div>
                  <Package aria-hidden="true" size={18} className="text-amber-700" />
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500">Paid orders without a usable map location.</p>
              </div>
            </section>

            <p className="text-[11px] leading-relaxed text-slate-500">
              Showing paid orders for {periodDescription(period).toLocaleLowerCase('en-IN')}. Map locations are aggregated to city or state level.
              {canViewRevenue && ` Total units: ${formatCount(totalUnits)}.`}
            </p>
          </aside>
        </div>
      </div>
    </div>
  )
}
