'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  AlertTriangle,
  Box,
  CalendarDays,
  CircleDollarSign,
  Clock3,
  FileDown,
  MapPin,
  Package,
  Search,
  ShoppingBag,
  Users,
} from 'lucide-react'
import { formatPrice } from '@/lib/utils/helpers'
import { StatCard } from '@/components/admin/AdminPrimitives'
import AdminDashboardRealtime from '@/components/admin/AdminDashboardRealtime'
import {
  getPercentChange,
  type DashboardDateRange,
  type DashboardPeriod,
} from '@/lib/admin/dashboard-data'

export type DashboardOrder = {
  id: string
  orderNumber: string
  customerName: string
  customerPhone: string
  createdAt: string
  total: number
  paymentMethod: 'razorpay' | 'cod'
  paymentStatus: string
  fulfillmentStatus: string
  products: string
}

export type DashboardProduct = {
  id: string
  name: string
  slug: string
  isActive: boolean
  imageUrl: string | null
  price: number | null
  stock: number
  unitsSold: number
  comingSoon: boolean
}

type ChartPoint = {
  date: string
  label: string
  revenue: number
  orders: number
  estimatedProfit: number
}

const ORDER_PAGE_SIZE = 8
const ORDER_FILTERS = ['all', 'pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded']

function formatDate(value: string) {
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(value))
}

function safeImageUrl(value: string | null) {
  if (!value) return null
  if (value.startsWith('/') && !value.startsWith('//')) return value
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' && (url.hostname.endsWith('.supabase.co') || url.hostname === 'res.cloudinary.com')) {
      return value
    }
  } catch {
    return null
  }
  return null
}

function badgeStyle(status: string) {
  const styles: Record<string, string> = {
    pending: 'bg-amber-50 text-amber-800 ring-amber-200',
    confirmed: 'bg-blue-50 text-blue-800 ring-blue-200',
    processing: 'bg-violet-50 text-violet-800 ring-violet-200',
    shipped: 'bg-indigo-50 text-indigo-800 ring-indigo-200',
    delivered: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
    cancelled: 'bg-rose-50 text-rose-800 ring-rose-200',
    refunded: 'bg-slate-100 text-slate-700 ring-slate-200',
    paid: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
    failed: 'bg-rose-50 text-rose-800 ring-rose-200',
    created: 'bg-amber-50 text-amber-800 ring-amber-200',
  }
  return styles[status.toLowerCase()] ?? 'bg-slate-100 text-slate-700 ring-slate-200'
}

function getPaymentLabel(order: DashboardOrder) {
  if (order.paymentStatus === 'refunded' || order.fulfillmentStatus === 'refunded') return 'Refunded'
  if (order.paymentStatus === 'paid') return 'Paid'
  if (order.paymentStatus === 'failed') return 'Failed'
  if (order.paymentMethod === 'cod') return 'COD, unpaid'
  return 'Pending'
}

function Trend({ current, previous, label }: { current: number; previous: number; label: string }) {
  const change = getPercentChange(current, previous)
  if (change === null) {
    return <span className="text-xs text-slate-500">{current > 0 ? 'No previous-period baseline' : label}</span>
  }
  const positive = change >= 0
  const Icon = positive ? ArrowUpRight : ArrowDownRight
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-medium ${positive ? 'text-emerald-700' : 'text-rose-700'}`}>
      <Icon aria-hidden="true" size={14} />
      {Math.abs(change).toFixed(1)}% <span className="font-normal text-slate-500">{label}</span>
    </span>
  )
}

function LineChart({
  title,
  metric,
  points,
  color,
  formatValue,
}: {
  title: string
  metric: 'revenue' | 'orders' | 'estimatedProfit'
  points: ChartPoint[]
  color: string
  formatValue: (value: number) => string
}) {
  const valueLabel = metric === 'orders' ? 'Orders' : metric === 'estimatedProfit' ? 'Estimated profit' : 'Revenue'
  const values = points.map((point) => point[metric])
  const total = values.reduce((sum, value) => sum + value, 0)
  const max = Math.max(...values, 0)
  const width = 560
  const height = 180
  const leftPadding = 64
  const rightPadding = 12
  const verticalPadding = 16
  const coordinates = values.map((value, index) => {
    const x = points.length < 2
      ? leftPadding + (width - leftPadding - rightPadding) / 2
      : leftPadding + (index / (points.length - 1)) * (width - leftPadding - rightPadding)
    const y = height - verticalPadding - (max > 0 ? (value / max) * (height - verticalPadding * 2) : 0)
    return `${x},${y}`
  }).join(' ')
  const hasData = values.some((value) => value > 0)
  const axisFormat = (value: number) => new Intl.NumberFormat('en-IN', {
    ...(metric !== 'orders' ? { style: 'currency' as const, currency: 'INR' } : {}),
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value)

  return (
    <section className="min-w-0 rounded-2xl border border-[#E2E9E4] bg-white p-4 shadow-[0_2px_12px_rgba(20,50,35,0.055)] sm:p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-[#183628]">{title}</h3>
          <p className="mt-1 text-xs text-slate-500">
            {metric === 'revenue' ? 'Paid orders by order date' : metric === 'orders' ? 'Orders placed' : 'Uses current product costs'}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs font-medium text-slate-500">Selected period</p>
          <p className="mt-1 text-base font-semibold tabular-nums text-[#183628]">{formatValue(total)}</p>
        </div>
      </div>
      {points.length === 0 ? (
        <div className="flex h-44 items-center justify-center text-sm text-slate-500">No sales data for this period.</div>
      ) : (
        <>
          <svg
            role="img"
            aria-label={`${title} chart for ${points.length} intervals, total ${formatValue(total)}`}
            viewBox={`0 0 ${width} ${height}`}
            className="mt-4 h-44 w-full overflow-visible"
            preserveAspectRatio="none"
          >
            {[0, 1, 2, 3].map((line) => {
              const y = verticalPadding + (line / 3) * (height - verticalPadding * 2)
              const value = max * (1 - line / 3)
              return (
                <g key={line}>
                  <line x1={leftPadding} x2={width} y1={y} y2={y} stroke="#E8EEE9" strokeWidth="1" />
                  <text x="0" y={y + 4} fill="#64748B" fontSize="10">
                    {max > 0 || line === 3 ? axisFormat(value) : ''}
                  </text>
                </g>
              )
            })}
            <polyline
              fill="none"
              points={coordinates}
              stroke={color}
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
            {values.map((value, index) => {
              const [x, y] = coordinates.split(' ')[index].split(',')
              const showMarker = points.length <= 30 ||
                index % Math.ceil(points.length / 15) === 0 ||
                index === values.length - 1
              return (
                <g
                  key={`${points[index].date}-${index}`}
                  role="img"
                  aria-label={`${points[index].label}: ${valueLabel} ${formatValue(value)}`}
                  tabIndex={0}
                  className="outline-none focus-visible:opacity-70"
                >
                  <title>{`${points[index].label}: ${valueLabel} ${formatValue(value)}`}</title>
                  {showMarker && <circle cx={x} cy={y} r="3.5" fill={color} />}
                  <circle cx={x} cy={y} r="8" fill="transparent" />
                </g>
              )
            })}
          </svg>
          <div className="mt-1 flex justify-between text-[11px] text-slate-500">
            <span>{points[0]?.label}</span>
            {points.length > 2 && <span>{points[Math.floor(points.length / 2)]?.label}</span>}
            {points.length > 1 && <span>{points[points.length - 1]?.label}</span>}
          </div>
          {!hasData && (
            <p className="mt-3 text-center text-xs text-slate-500">
              {metric === 'revenue' ? 'No paid revenue in this period.' : 'No orders in this period.'}
            </p>
          )}
          <details className="mt-3 border-t border-[#E8EEE9] pt-2 text-xs">
            <summary className="cursor-pointer font-medium text-[#1F4D3A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52]">
              View chart data
            </summary>
            <ul className="mt-2 max-h-36 space-y-1 overflow-y-auto pr-2">
              {points.map((point) => (
                <li key={`${metric}-${point.date}`} className="flex justify-between gap-3 text-slate-600">
                  <span>{point.label}</span>
                  <span className="font-medium tabular-nums text-[#183628]">{formatValue(point[metric])}</span>
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
    </section>
  )
}

function PeriodControl({ range }: { range: DashboardDateRange }) {
  const router = useRouter()
  const [from, setFrom] = useState(range.from)
  const [to, setTo] = useState(range.to)
  const [dateError, setDateError] = useState('')

  const changePeriod = (period: DashboardPeriod) => {
    setDateError('')
    router.push(`/admin?period=${period}`)
  }

  const applyCustomRange = () => {
    if (!from || !to || from > to || from > range.today || to > range.today) {
      setDateError('Choose a valid date range ending today or earlier.')
      return
    }
    router.push(`/admin?period=custom&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`)
  }

  return (
    <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
      <label className="sr-only" htmlFor="dashboard-period">Sales date range</label>
      <select
        id="dashboard-period"
        value={range.period}
        onChange={(event) => changePeriod(event.target.value as DashboardPeriod)}
        className="h-10 w-full rounded-lg border border-[#D8E2DB] bg-white px-3 text-sm text-[#183628] outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52] sm:w-auto"
      >
        <option value="today">Today</option>
        <option value="7d">Last 7 days</option>
        <option value="30d">Last 30 days</option>
        <option value="90d">Last 90 days</option>
        <option value="custom">Custom range</option>
      </select>
      {range.period === 'custom' && (
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          <label className="sr-only" htmlFor="dashboard-from">Start date</label>
          <input
            id="dashboard-from"
            type="date"
            value={from}
            max={to < range.today ? to : range.today}
            onChange={(event) => setFrom(event.target.value)}
            className="h-10 rounded-lg border border-[#D8E2DB] bg-white px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52]"
          />
          <label className="sr-only" htmlFor="dashboard-to">End date</label>
          <input
            id="dashboard-to"
            type="date"
            value={to}
            max={range.today}
            min={from}
            onChange={(event) => setTo(event.target.value)}
            className="h-10 rounded-lg border border-[#D8E2DB] bg-white px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52]"
          />
          <button
            type="button"
            onClick={applyCustomRange}
            className="h-10 rounded-lg bg-[#1F4D3A] px-4 text-sm font-medium text-white transition hover:bg-[#2F6B52] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52] focus-visible:ring-offset-2"
          >
            Apply
          </button>
          {dateError && <p role="alert" className="text-xs text-rose-700 sm:self-center">{dateError}</p>}
        </div>
      )}
    </div>
  )
}

export default function AdminDashboard({
  adminName,
  orders,
  products,
  chart,
  dateRange,
  canViewProfit,
  currentRevenue,
  previousRevenue,
  currentEstimatedProfit,
  previousEstimatedProfit,
  profitCostedUnits,
  profitTotalUnits,
  currentOrderCount,
  previousOrderCount,
  pendingOrderCount,
  activeProductCount,
  lowStockProductCount,
  followUpsDueToday,
}: {
  adminName: string
  orders: DashboardOrder[]
  products: DashboardProduct[]
  chart: ChartPoint[]
  dateRange: DashboardDateRange
  canViewProfit: boolean
  currentRevenue: number
  previousRevenue: number
  currentEstimatedProfit: number | null
  previousEstimatedProfit: number | null
  profitCostedUnits: number
  profitTotalUnits: number
  currentOrderCount: number
  previousOrderCount: number
  pendingOrderCount: number
  activeProductCount: number
  lowStockProductCount: number
  followUpsDueToday: number
}) {
  const [orderSearch, setOrderSearch] = useState('')
  const [orderStatus, setOrderStatus] = useState('all')
  const [orderSort, setOrderSort] = useState<'newest' | 'oldest' | 'highest'>('newest')
  const [orderPage, setOrderPage] = useState(0)
  const orderRows = useMemo(() => {
    const query = orderSearch.trim().toLocaleLowerCase('en-IN')
    return orders.filter((order) => {
      const matchesStatus = orderStatus === 'all' || order.fulfillmentStatus === orderStatus
      const matchesSearch = !query || [
        order.orderNumber,
        order.customerName,
        order.customerPhone,
        order.products,
      ].some((value) => value.toLocaleLowerCase('en-IN').includes(query))
      return matchesStatus && matchesSearch
    }).sort((a, b) => {
      if (orderSort === 'highest') return b.total - a.total
      const difference = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      return orderSort === 'newest' ? -difference : difference
    })
  }, [orderSearch, orderSort, orderStatus, orders])
  const pageCount = Math.max(1, Math.ceil(orderRows.length / ORDER_PAGE_SIZE))
  const visibleOrders = orderRows.slice(orderPage * ORDER_PAGE_SIZE, (orderPage + 1) * ORDER_PAGE_SIZE)
  const topProducts = products.slice(0, 6)

  const rangeLabel = dateRange.from === dateRange.to
    ? new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }).format(new Date(`${dateRange.from}T00:00:00+05:30`))
    : `${new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(`${dateRange.from}T00:00:00+05:30`))} – ${new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(new Date(`${dateRange.to}T00:00:00+05:30`))}`

  const exportSalesCsv = () => {
    const csvRows = [
      [
        'Period starting',
        'Paid revenue (INR)',
        'Orders placed',
        ...(canViewProfit ? ['Estimated gross profit (INR)'] : []),
      ],
      ...chart.map((point) => [
        point.date,
        point.revenue.toFixed(2),
        String(point.orders),
        ...(canViewProfit ? [point.estimatedProfit.toFixed(2)] : []),
      ]),
    ]
    const csv = csvRows
      .map((row) => row.map((value) => `"${value.replace(/"/g, '""')}"`).join(','))
      .join('\r\n')
    const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `fresh-ride-sales-${dateRange.from}-to-${dateRange.to}.csv`
    anchor.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 0)
  }

  return (
    <div className="min-w-0 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <AdminDashboardRealtime />
      <div className="mx-auto max-w-[1480px]">
        <section className="mb-6 flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <p className="text-sm font-medium text-[#2F6B52]">Store overview</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#183628] sm:text-3xl">Dashboard</h1>
            <p className="mt-1 text-sm text-slate-600">Welcome back, {adminName}. Here&apos;s your store performance.</p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <p className="text-xs text-slate-500 sm:mr-2">{rangeLabel}</p>
            <PeriodControl key={`${dateRange.period}-${dateRange.from}-${dateRange.to}`} range={dateRange} />
          </div>
        </section>

        <section aria-label="Store metrics" className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          <StatCard
            label="Total revenue"
            value={formatPrice(currentRevenue)}
            description="Paid order revenue"
            icon={CircleDollarSign}
            accent="emerald"
            footer={<Trend current={currentRevenue} previous={previousRevenue} label="vs previous period" />}
          />
          <StatCard
            label="Total orders"
            value={currentOrderCount.toLocaleString('en-IN')}
            description="Orders placed in selected period"
            icon={ShoppingBag}
            accent="blue"
            footer={<Trend current={currentOrderCount} previous={previousOrderCount} label="vs previous period" />}
          />
          <StatCard
            label="Pending orders"
            value={pendingOrderCount.toLocaleString('en-IN')}
            description="Current fulfilment queue"
            icon={Clock3}
            accent="amber"
          />
          <StatCard
            label="Active products"
            value={activeProductCount.toLocaleString('en-IN')}
            description="Currently published"
            icon={Package}
            accent="violet"
          />
          <StatCard
            label="Low stock"
            value={lowStockProductCount.toLocaleString('en-IN')}
            description="Active products at or below their threshold"
            icon={AlertTriangle}
            accent="rose"
            footer={<Link href="/admin/products" className="text-xs font-medium text-[#1F4D3A] underline-offset-2 hover:underline">Review stock levels</Link>}
          />
          <StatCard
            label="Follow-ups due today"
            value={followUpsDueToday.toLocaleString('en-IN')}
            description="B2B enquiries with a follow-up date today"
            icon={CalendarDays}
            accent="cyan"
            footer={<Link href="/admin/enquiries" className="text-xs font-medium text-[#1F4D3A] underline-offset-2 hover:underline">Review enquiries</Link>}
          />
          {canViewProfit && (
            <StatCard
              label="Estimated gross profit"
              value={currentEstimatedProfit === null ? '—' : formatPrice(currentEstimatedProfit)}
              description="Add product costs to see estimates"
              icon={CircleDollarSign}
              accent="emerald"
              footer={
                <div className="space-y-1">
                  {currentEstimatedProfit !== null && previousEstimatedProfit !== null && (
                    <Trend current={currentEstimatedProfit} previous={previousEstimatedProfit} label="vs previous period" />
                  )}
                  <p className="text-xs text-slate-500">
                    Cost entered for {profitCostedUnits.toLocaleString('en-IN')} of {profitTotalUnits.toLocaleString('en-IN')} units
                  </p>
                  {profitCostedUnits === 0 && (
                    <Link href="/admin/products" className="text-xs font-medium text-[#1F4D3A] underline-offset-2 hover:underline">
                      Enter product costs
                    </Link>
                  )}
                </div>
              }
            />
          )}
        </section>

        <Link
          href="/admin/sales-map"
          className="group mb-6 flex items-center justify-between gap-4 rounded-2xl border border-[#D8E5DC] bg-white p-4 shadow-[0_2px_12px_rgba(20,50,35,0.055)] transition hover:border-[#9DB9A6] hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52] motion-reduce:transition-none sm:p-5"
        >
          <span className="flex min-w-0 items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EAF2EC] text-[#1F4D3A]">
              <MapPin aria-hidden="true" size={20} />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-[#183628]">Live Sales Map of India</span>
              <span className="mt-1 block text-xs text-slate-500">Explore paid orders by state and city</span>
            </span>
          </span>
          <ArrowRight aria-hidden="true" size={18} className="shrink-0 text-[#2F6B52] transition-transform group-hover:translate-x-1 motion-reduce:transition-none" />
        </Link>

        <section aria-labelledby="sales-heading" className="mb-6">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 id="sales-heading" className="text-lg font-semibold text-[#183628]">Sales performance</h2>
              <p className="mt-1 text-xs text-slate-500">
                Revenue is grouped by order date and excludes refunded or cancelled orders.
                {canViewProfit && ' Profit is a rough estimate using current costs (not historical costs); it excludes uncosted units, shipping, fees, and overhead.'}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-500">{chart.length} data points</span>
              <button
                type="button"
                onClick={exportSalesCsv}
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#D8E2DB] bg-white px-3 text-xs font-medium text-[#1F4D3A] transition hover:bg-[#F3F7F4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52]"
              >
                <FileDown aria-hidden="true" size={15} />
                Export CSV
              </button>
            </div>
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            <LineChart
              title="Revenue"
              metric="revenue"
              points={chart}
              color="#1F4D3A"
              formatValue={formatPrice}
            />
            <LineChart
              title="Orders"
              metric="orders"
              points={chart}
              color="#527DB2"
              formatValue={(value) => value.toLocaleString('en-IN')}
            />
            {canViewProfit && (
              <LineChart
                title="Estimated gross profit"
                metric="estimatedProfit"
                points={chart}
                color="#9A6B18"
                formatValue={formatPrice}
              />
            )}
          </div>
        </section>

        <section aria-labelledby="recent-orders-heading" className="mb-6 overflow-hidden rounded-2xl border border-[#E2E9E4] bg-white shadow-[0_2px_12px_rgba(20,50,35,0.055)]">
          <div className="flex flex-col gap-4 border-b border-[#E8EEE9] p-4 sm:p-5 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <h2 id="recent-orders-heading" className="text-lg font-semibold text-[#183628]">Recent orders</h2>
              <p className="mt-1 text-xs text-slate-500">Latest 100 orders · Search, filter and sort this list</p>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <label className="relative min-w-0 sm:col-span-1">
                <Search aria-hidden="true" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={orderSearch}
                  onChange={(event) => {
                    setOrderSearch(event.target.value)
                    setOrderPage(0)
                  }}
                  placeholder="Search recent orders"
                  aria-label="Search recent orders"
                  className="h-10 w-full rounded-lg border border-[#D8E2DB] bg-white pl-9 pr-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52]"
                />
              </label>
              <label>
                <span className="sr-only">Filter orders by status</span>
                <select
                  value={orderStatus}
                  onChange={(event) => {
                    setOrderStatus(event.target.value)
                    setOrderPage(0)
                  }}
                  className="h-10 w-full rounded-lg border border-[#D8E2DB] bg-white px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52]"
                >
                  {ORDER_FILTERS.map((status) => (
                    <option key={status} value={status}>{status === 'all' ? 'All statuses' : status[0].toUpperCase() + status.slice(1)}</option>
                  ))}
                </select>
              </label>
              <label>
                <span className="sr-only">Sort recent orders</span>
                <select
                  value={orderSort}
                  onChange={(event) => setOrderSort(event.target.value as typeof orderSort)}
                  className="h-10 w-full rounded-lg border border-[#D8E2DB] bg-white px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52]"
                >
                  <option value="newest">Newest first</option>
                  <option value="oldest">Oldest first</option>
                  <option value="highest">Highest total</option>
                </select>
              </label>
            </div>
          </div>

          {visibleOrders.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <ShoppingBag aria-hidden="true" size={26} className="mx-auto mb-2 text-slate-400" />
              <h3 className="font-medium text-[#183628]">{orders.length ? 'No orders match these filters' : 'No orders yet'}</h3>
              <p className="mt-1 text-sm text-slate-500">{orders.length ? 'Try another search or status.' : 'New customer orders will appear here.'}</p>
            </div>
          ) : (
            <>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[900px] text-sm">
                  <thead className="bg-[#F5F8F5] text-left text-xs font-medium text-slate-600">
                    <tr>
                      <th scope="col" className="w-12 px-3 py-3 text-right">#</th>
                      <th scope="col" className="px-5 py-3">Order</th>
                      <th scope="col" className="px-5 py-3">Customer</th>
                      <th scope="col" className="px-5 py-3">Product</th>
                      <th scope="col" className="px-5 py-3">Payment</th>
                      <th scope="col" className="px-5 py-3">Fulfilment</th>
                      <th scope="col" className="px-5 py-3 text-right">Total</th>
                      <th scope="col" className="px-5 py-3 text-right">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8EEE9]">
                    {visibleOrders.map((order, index) => (
                      <tr key={order.id} className="hover:bg-[#F9FBF9]">
                        <td className="px-3 py-3 text-right text-xs tabular-nums text-slate-500">{orderPage * ORDER_PAGE_SIZE + index + 1}</td>
                        <td className="px-5 py-3">
                          <span className="font-semibold text-[#183628]">{order.orderNumber}</span>
                          <time className="mt-1 block text-xs text-slate-500">{formatDate(order.createdAt)}</time>
                        </td>
                        <td className="max-w-48 px-5 py-3">
                          <p className="truncate font-medium text-slate-800">{order.customerName}</p>
                          <p className="mt-0.5 text-xs text-slate-500">{order.customerPhone}</p>
                        </td>
                        <td className="max-w-64 px-5 py-3 text-slate-600">
                          <p className="line-clamp-2">{order.products || 'Product details unavailable'}</p>
                        </td>
                        <td className="px-5 py-3">
                          <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${badgeStyle(order.paymentStatus)}`}>
                            {getPaymentLabel(order)}
                          </span>
                        </td>
                        <td className="px-5 py-3">
                          <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${badgeStyle(order.fulfillmentStatus)}`}>
                            {order.fulfillmentStatus[0].toUpperCase() + order.fulfillmentStatus.slice(1)}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-right font-semibold tabular-nums text-[#183628]">{formatPrice(order.total)}</td>
                        <td className="px-5 py-3 text-right">
                          <Link href="/admin/orders" className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-[#1F4D3A] hover:bg-[#EEF5F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52]">
                            View <ArrowRight aria-hidden="true" size={13} />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="divide-y divide-[#E8EEE9] md:hidden">
                {visibleOrders.map((order, index) => (
                  <article key={order.id} className="p-4">
                    <p className="mb-2 text-[11px] font-medium tabular-nums text-slate-500">Record {orderPage * ORDER_PAGE_SIZE + index + 1} of {orderRows.length}</p>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#183628]">{order.orderNumber}</p>
                        <p className="mt-1 truncate text-sm text-slate-700">{order.customerName}</p>
                        <time className="mt-0.5 block text-xs text-slate-500">{formatDate(order.createdAt)}</time>
                      </div>
                      <p className="shrink-0 font-semibold tabular-nums text-[#183628]">{formatPrice(order.total)}</p>
                    </div>
                    <p className="mt-3 line-clamp-2 text-xs text-slate-600">{order.products || 'Product details unavailable'}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${badgeStyle(order.paymentStatus)}`}>{getPaymentLabel(order)}</span>
                      <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${badgeStyle(order.fulfillmentStatus)}`}>
                        {order.fulfillmentStatus[0].toUpperCase() + order.fulfillmentStatus.slice(1)}
                      </span>
                      <Link href="/admin/orders" className="ml-auto inline-flex min-h-8 items-center gap-1 rounded px-2 text-xs font-medium text-[#1F4D3A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52]">
                        View <ArrowRight aria-hidden="true" size={13} />
                      </Link>
                    </div>
                  </article>
                ))}
              </div>
              <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E8EEE9] px-4 py-3 text-xs text-slate-600 sm:px-5">
                <span>
                  Showing {orderRows.length ? orderPage * ORDER_PAGE_SIZE + 1 : 0}–
                  {Math.min((orderPage + 1) * ORDER_PAGE_SIZE, orderRows.length)} of {orderRows.length}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={orderPage === 0}
                    onClick={() => setOrderPage((page) => page - 1)}
                    className="rounded-md border border-[#D8E2DB] px-3 py-1.5 font-medium text-[#183628] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52]"
                  >
                    Previous
                  </button>
                  <span className="tabular-nums">Page {orderPage + 1} of {pageCount}</span>
                  <button
                    type="button"
                    disabled={orderPage + 1 >= pageCount}
                    onClick={() => setOrderPage((page) => page + 1)}
                    className="rounded-md border border-[#D8E2DB] px-3 py-1.5 font-medium text-[#183628] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52]"
                  >
                    Next
                  </button>
                </div>
              </footer>
            </>
          )}
        </section>

        <section aria-labelledby="product-overview-heading" className="rounded-2xl border border-[#E2E9E4] bg-white shadow-[0_2px_12px_rgba(20,50,35,0.055)]">
          <div className="flex items-center justify-between gap-4 border-b border-[#E8EEE9] p-4 sm:p-5">
            <div>
              <h2 id="product-overview-heading" className="text-lg font-semibold text-[#183628]">Product overview</h2>
              <p className="mt-1 text-xs text-slate-500">Stock and units sold in the selected period</p>
            </div>
            <Link href="/admin/products" className="inline-flex items-center gap-1 whitespace-nowrap rounded px-2 py-1 text-sm font-medium text-[#1F4D3A] hover:bg-[#EEF5F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52]">
              View products <ArrowRight aria-hidden="true" size={14} />
            </Link>
          </div>
          {topProducts.length === 0 ? (
            <div className="p-10 text-center">
              <Box aria-hidden="true" size={26} className="mx-auto mb-2 text-slate-400" />
              <p className="font-medium text-[#183628]">No products yet</p>
              <Link href="/admin/products/new" className="mt-3 inline-flex text-sm font-medium text-[#1F4D3A] hover:underline">Add a product</Link>
            </div>
          ) : (
            <div className="grid gap-0 sm:grid-cols-2 xl:grid-cols-3">
              {topProducts.map((product) => {
                const image = safeImageUrl(product.imageUrl)
                return (
                  <Link
                    key={product.id}
                    href={`/admin/products/${product.id}`}
                    className="flex min-w-0 items-center gap-3 border-b border-[#E8EEE9] p-4 transition hover:bg-[#F9FBF9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2F6B52]"
                  >
                    <span className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#F3F7F4] text-[#50725E]">
                      {image ? (
                        <Image src={image} alt="" fill sizes="56px" unoptimized className="object-cover" />
                      ) : (
                        <Package aria-hidden="true" size={20} />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-[#183628]">{product.name}</span>
                      <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                        <span>{product.price === null ? 'Price unavailable' : formatPrice(product.price)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{product.unitsSold} sold</span>
                      </span>
                      <span className="mt-1.5 flex flex-wrap gap-1">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${product.isActive ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
                          {product.isActive ? 'Active' : 'Hidden'}
                        </span>
                        {product.comingSoon && (
                          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-800">Coming soon</span>
                        )}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className={`block text-sm font-semibold tabular-nums ${product.stock === 0 ? 'text-rose-700' : product.stock <= 10 ? 'text-amber-700' : 'text-[#183628]'}`}>
                        {product.stock}
                      </span>
                      <span className={`text-[11px] ${product.stock === 0 ? 'text-rose-700' : product.stock <= 10 ? 'text-amber-700' : 'text-slate-500'}`}>
                        {product.stock === 0 ? 'out of stock' : product.stock <= 10 ? 'low stock' : product.isActive ? 'active' : 'hidden'}
                      </span>
                    </span>
                  </Link>
                )
              })}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[#E8EEE9] px-4 py-3 text-xs text-slate-500 sm:px-5">
            <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-amber-500" /> Low stock: 10 units or fewer</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-rose-600" /> Out of stock: 0 units</span>
            <span className="inline-flex items-center gap-1.5"><Users aria-hidden="true" size={13} /> Product data from live catalogue</span>
          </div>
        </section>
      </div>
    </div>
  )
}
