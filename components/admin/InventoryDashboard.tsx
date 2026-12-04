'use client'

import Image from 'next/image'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import {
  AlertTriangle,
  ArrowDown,
  ArrowDownRight,
  ArrowLeftRight,
  ArrowUp,
  ArrowUpRight,
  Boxes,
  Check,
  ChevronDown,
  CircleHelp,
  Clock3,
  Download,
  ExternalLink,
  LoaderCircle,
  Minus,
  Package,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import {
  ADMIN_PRODUCT_STOCK_CHANNEL,
  STOCK_ADJUSTMENT_REASONS,
  STOCK_UPDATED_EVENT,
} from '@/lib/inventory/constants'
import type { InventorySnapshot, InventoryVariant } from '@/lib/inventory/server'
import { formatPrice } from '@/lib/utils/helpers'
import type { HealthSlice } from '@/components/admin/InventoryCharts'
import styles from './InventoryDashboard.module.css'

type StockFilter = 'all' | 'low' | 'out' | 'pending'
type SortMode = 'name' | 'available-asc' | 'available-desc' | 'on-hand-desc' | 'pending-desc'
type VariantMovement = {
  id: string
  variant_id: string
  delta: number
  qty_before: number
  qty_after: number
  reason: string
  note: string | null
  order_id: string | null
  created_by: string | null
  created_at: string
  order_number: string | null
  actor_name: string | null
}
type VariantDetails = {
  variant: InventoryVariant
  movements: VariantMovement[]
  truncated: boolean
}
type ApiError = { error?: string }

const REASONS = [
  { value: STOCK_ADJUSTMENT_REASONS.restock, label: 'Restock' },
  { value: STOCK_ADJUSTMENT_REASONS.damaged, label: 'Damaged' },
  { value: STOCK_ADJUSTMENT_REASONS.returned, label: 'Returned' },
  { value: STOCK_ADJUSTMENT_REASONS.correction, label: 'Correction' },
  { value: STOCK_ADJUSTMENT_REASONS.sample, label: 'Sample' },
] as const

const PAGE_SIZE = 10
const InventorySparkline = dynamic(
  () => import('@/components/admin/InventoryCharts').then((module) => module.InventorySparklineChart),
  { ssr: false, loading: () => <span className="block h-7 w-[5.5rem] animate-pulse rounded bg-slate-100" aria-hidden="true" /> }
)
const InventoryHealthRing = dynamic(
  () => import('@/components/admin/InventoryCharts').then((module) => module.InventoryHealthRingChart),
  { ssr: false, loading: () => <span className="block h-32 w-32 animate-pulse rounded-full bg-slate-100" aria-hidden="true" /> }
)
const InventoryLineChart = dynamic(
  () => import('@/components/admin/InventoryCharts').then((module) => module.InventoryLineChartSvg),
  { ssr: false, loading: () => <span className="block h-36 w-full animate-pulse rounded bg-slate-100" aria-hidden="true" /> }
)
const MAX_STOCK = 2147483647

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function getImageSrc(value: string | null): string | null {
  const source = value?.trim()
  if (!source || source.startsWith('//')) return null
  if (source.startsWith('/')) return source
  try {
    const url = new URL(source)
    if (url.protocol === 'https:' && (url.hostname.endsWith('.supabase.co') || url.hostname === 'res.cloudinary.com')) {
      return source
    }
  } catch {
    return null
  }
  return null
}

function formatNumber(value: number) {
  return new Intl.NumberFormat('en-IN').format(value)
}

function formatShortDate(value: string) {
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(value))
}

function getRelativeTime(value: string) {
  const seconds = Math.round((new Date(value).getTime() - Date.now()) / 1000)
  const formatter = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ['year', 60 * 60 * 24 * 365],
    ['month', 60 * 60 * 24 * 30],
    ['week', 60 * 60 * 24 * 7],
    ['day', 60 * 60 * 24],
    ['hour', 60 * 60],
    ['minute', 60],
  ]
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) return formatter.format(Math.round(seconds / size), unit)
  }
  return formatter.format(seconds, 'second')
}

function RelativeTime({ value }: { value: string }) {
  const [label, setLabel] = useState(() => formatShortDate(value))
  useEffect(() => {
    const timer = window.setTimeout(() => setLabel(getRelativeTime(value)), 0)
    return () => window.clearTimeout(timer)
  }, [value])
  return <time dateTime={value}>{label}</time>
}

function getStatusLabel(status: InventoryVariant['status']) {
  if (status === 'out') return 'Out of stock'
  if (status === 'low') return 'Low stock'
  return 'In stock'
}

function getMovementLabel(reason: string) {
  const labels: Record<string, string> = {
    opening_balance: 'Opening balance',
    restock: 'Restock',
    damaged: 'Damaged',
    returned: 'Returned',
    correction: 'Correction',
    sample: 'Sample',
    order_confirmed: 'Order confirmed',
    order_cancelled: 'Order cancelled',
    return_restocked: 'Return restocked',
  }
  return labels[reason] ?? reason.replace(/_/g, ' ')
}

function csvCell(value: string | number | null) {
  const text = value == null ? '' : String(value)
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text
  return `"${safe.replace(/"/g, '""')}"`
}

function useAnimatedCount(target: number) {
  const [value, setValue] = useState(target)
  useEffect(() => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let frame = 0
    frame = requestAnimationFrame((startedAt) => {
      if (reduceMotion) {
        setValue(target)
        return
      }
      const duration = 260
      const update = (now: number) => {
        const progress = Math.min(1, (now - startedAt) / duration)
        setValue(Math.round(target * (1 - (1 - progress) ** 3)))
        if (progress < 1) frame = requestAnimationFrame(update)
      }
      setValue(0)
      frame = requestAnimationFrame(update)
    })
    return () => cancelAnimationFrame(frame)
  }, [target])
  return value
}

function useDialogFocus(ref: RefObject<HTMLElement | null>, open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const dialog = ref.current
    const getFocusable = () => [...(dialog?.querySelectorAll<HTMLElement>(
      'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    ) ?? [])]
    getFocusable()[0]?.focus()

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
        return
      }
      if (event.key !== 'Tab') return
      const items = getFocusable()
      if (!items.length) {
        event.preventDefault()
        dialog?.focus()
        return
      }
      const first = items[0]
      const last = items[items.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    dialog?.addEventListener('keydown', handleKeyDown)
    return () => {
      dialog?.removeEventListener('keydown', handleKeyDown)
      previous?.focus()
    }
  }, [open, onClose, ref])
}

function StatusBadge({ status }: { status: InventoryVariant['status'] }) {
  const className = status === 'out'
    ? 'bg-rose-50 text-rose-800 ring-rose-200'
    : status === 'low'
      ? 'bg-amber-50 text-amber-900 ring-amber-200'
      : 'bg-emerald-50 text-emerald-900 ring-emerald-200'
  const Icon = status === 'out' ? AlertTriangle : status === 'low' ? CircleHelp : Check
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${className}`}>
      <Icon aria-hidden="true" size={13} />
      {getStatusLabel(status)}
    </span>
  )
}

function StockBar({ variant }: { variant: InventoryVariant }) {
  const denominator = Math.max(variant.on_hand, variant.reorder_at, 1)
  const availableWidth = Math.min(100, (variant.available / denominator) * 100)
  const committedWidth = Math.min(100 - availableWidth, (variant.committed / denominator) * 100)
  const reorderPosition = Math.min(100, (variant.reorder_at / denominator) * 100)
  return (
    <div>
      <div
        role="img"
        aria-label={`${variant.committed} committed, ${variant.available} available, reorder level ${variant.reorder_at}`}
        className="relative h-2.5 rounded-full bg-slate-100"
      >
        <span className="absolute inset-0 overflow-hidden rounded-full">
          <span className="absolute inset-y-0 left-0 rounded-l-full bg-[#1F6A45]" style={{ width: `${availableWidth}%` }} />
          <span className="absolute inset-y-0 bg-amber-400" style={{ left: `${availableWidth}%`, width: `${committedWidth}%` }} />
        </span>
        <span className="absolute -top-0.5 -bottom-0.5 z-[1] w-px bg-slate-800/70" style={{ left: `${reorderPosition}%` }} />
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-slate-500">
        <span>{formatNumber(variant.available)} available</span>
        <span>Reorder {formatNumber(variant.reorder_at)}</span>
      </div>
    </div>
  )
}

function StatCard({
  label,
  value,
  icon,
  tone,
  sparkline,
  comparison,
  onClick,
  delay,
}: {
  label: string
  value: number
  icon: ReactNode
  tone: 'green' | 'blue' | 'amber' | 'rose'
  sparkline: number[]
  comparison: string
  onClick?: () => void
  delay: number
}) {
  const count = useAnimatedCount(value)
  const tones = {
    green: 'bg-emerald-50 text-emerald-800',
    blue: 'bg-sky-50 text-sky-800',
    amber: 'bg-amber-50 text-amber-900',
    rose: 'bg-rose-50 text-rose-800',
  }
  const content = (
    <>
      <div className="flex items-start justify-between gap-3">
        <span className="text-sm font-medium text-slate-600">{label}</span>
        <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${tones[tone]}`}>{icon}</span>
      </div>
      <div className="mt-3 flex items-end justify-between gap-2">
        <span className="text-3xl font-semibold tracking-tight tabular-nums text-[#183628]">{formatNumber(count)}</span>
        <InventorySparkline values={sparkline} label={`Daily inventory movement for ${label}, last 14 days`} />
      </div>
      <p className="mt-2 text-[11px] text-slate-500">{comparison}</p>
    </>
  )
  const className = `block w-full rounded-2xl border border-[#E2E9E4] bg-white p-4 text-left shadow-[0_1px_2px_rgba(20,50,35,0.04)] transition duration-200 hover:-translate-y-0.5 hover:border-[#B9CDBF] hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A4731] motion-reduce:transform-none motion-reduce:transition-none sm:p-5 ${styles.cardEnter} ${onClick ? 'cursor-pointer' : ''}`
  const style = { animationDelay: `${delay}ms` }
  return onClick
    ? <button type="button" className={className} style={style} onClick={onClick}>{content}</button>
    : <article className={className} style={style}>{content}</article>
}

function VariantThumbnail({ variant, size = 44 }: { variant: InventoryVariant; size?: number }) {
  const src = getImageSrc(variant.image_url)
  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#E8EEE9] bg-[#F5F8F5] text-[#4A7C59]"
      style={{ width: size, height: size }}
    >
      {src ? (
        <Image src={src} alt="" fill sizes={`${size}px`} className="object-cover" />
      ) : (
        <Package aria-hidden="true" size={size * 0.42} />
      )}
    </span>
  )
}

function RealtimeBadge({ connected }: { connected: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${connected ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${connected ? 'bg-emerald-500' : 'bg-slate-400'}`} aria-hidden="true" />
      {connected ? 'Live' : 'Connecting'}
    </span>
  )
}

export default function InventoryDashboard({ initialSnapshot }: { initialSnapshot: InventorySnapshot }) {
  const [snapshot, setSnapshot] = useState(initialSnapshot)
  const [activeFilter, setActiveFilter] = useState<StockFilter>('all')
  const [search, setSearch] = useState('')
  const [sortMode, setSortMode] = useState<SortMode>('name')
  const [page, setPage] = useState(1)
  const [refreshing, setRefreshing] = useState(false)
  const [pageError, setPageError] = useState('')
  const [connected, setConnected] = useState(false)
  const [pulseId, setPulseId] = useState<string | null>(null)
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null)
  const [detail, setDetail] = useState<VariantDetails | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')
  const [adjustOpen, setAdjustOpen] = useState(false)
  const [reorderInput, setReorderInput] = useState('')
  const [savingReorder, setSavingReorder] = useState(false)
  const [reorderMessage, setReorderMessage] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  const tableRef = useRef<HTMLElement | null>(null)
  const drawerRef = useRef<HTMLElement | null>(null)
  const supabase = useMemo(() => createClient(), [])
  const pulseTimer = useRef<number | null>(null)

  const refreshSnapshot = useCallback(async (quiet = false) => {
    if (!quiet) setRefreshing(true)
    setPageError('')
    try {
      const response = await fetch('/api/admin/inventory', { cache: 'no-store' })
      const result = await response.json() as InventorySnapshot & ApiError
      if (!response.ok || 'error' in result && result.error) {
        throw new Error(result.error ?? 'Could not refresh inventory.')
      }
      setSnapshot(result)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not refresh inventory.'
      setPageError(message)
    } finally {
      if (!quiet) setRefreshing(false)
    }
  }, [])

  const flashRow = useCallback((variantId: string) => {
    setPulseId(variantId)
    if (pulseTimer.current !== null) window.clearTimeout(pulseTimer.current)
    pulseTimer.current = window.setTimeout(() => setPulseId(null), 420)
  }, [])

  const updateStockFromRealtime = useCallback((variantId: string, quantity: number) => {
    setSnapshot((current) => {
      const nextVariants = current.variants.map((variant) => {
        if (variant.variant_id !== variantId) return variant
        const status: InventoryVariant['status'] = quantity <= 0
          ? 'out'
          : quantity <= variant.reorder_at ? 'low' : 'in_stock'
        return {
          ...variant,
          available: quantity,
          on_hand: quantity + variant.committed,
          status,
          pending_demand_warning: variant.pending_demand > quantity,
        }
      })
      return {
        ...current,
        variants: nextVariants,
        metrics: {
          ...current.metrics,
          total_units: nextVariants.reduce((sum, variant) => sum + variant.on_hand, 0),
          committed_units: nextVariants.reduce((sum, variant) => sum + variant.committed, 0),
          low_stock_count: nextVariants.filter((variant) => variant.status === 'low').length,
          out_of_stock_count: nextVariants.filter((variant) => variant.status === 'out').length,
          retail_value: nextVariants.reduce((sum, variant) => sum + variant.on_hand * variant.price, 0),
        },
      }
    })
  }, [])

  useEffect(() => {
    let active = true
    let channel: ReturnType<typeof supabase.channel> | null = null

    async function subscribe() {
      try {
        await supabase.realtime.setAuth()
        if (!active) return
        channel = supabase.channel(ADMIN_PRODUCT_STOCK_CHANNEL, { config: { private: true } })
        channel
          .on('broadcast', { event: STOCK_UPDATED_EVENT }, (message: unknown) => {
            if (!isRecord(message)) return
            const payload = isRecord(message.payload) ? message.payload : message
            if (
              typeof payload.variant_id === 'string' &&
              typeof payload.quantity === 'number' &&
              Number.isInteger(payload.quantity)
            ) {
              updateStockFromRealtime(payload.variant_id, payload.quantity)
              flashRow(payload.variant_id)
            }
            void refreshSnapshot(true)
          })
          .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => {
            void refreshSnapshot(true)
          })
          .subscribe((status) => {
            if (!active) return
            setConnected(status === 'SUBSCRIBED')
            if (status === 'SUBSCRIBED') void refreshSnapshot(true)
            if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
              console.error(`[${ADMIN_PRODUCT_STOCK_CHANNEL}] Realtime status: ${status}`)
              void refreshSnapshot(true)
            }
          })
      } catch (error) {
        if (!active) return
        console.error(`[${ADMIN_PRODUCT_STOCK_CHANNEL}] Realtime setup failed:`, error)
        setConnected(false)
        void refreshSnapshot(true)
      }
    }

    void subscribe()
    return () => {
      active = false
      if (pulseTimer.current !== null) window.clearTimeout(pulseTimer.current)
      if (channel) void supabase.removeChannel(channel)
    }
  }, [flashRow, refreshSnapshot, supabase, updateStockFromRealtime])

  useEffect(() => {
    const handleShortcut = (event: globalThis.KeyboardEvent) => {
      const target = event.target
      if (
        event.key === '/' &&
        !(target instanceof HTMLElement && (target.matches('input, textarea, select') || target.isContentEditable))
      ) {
        event.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', handleShortcut)
    return () => window.removeEventListener('keydown', handleShortcut)
  }, [])

  const variants = snapshot.variants
  const filterCounts = useMemo(() => ({
    all: variants.length,
    low: variants.filter((variant) => variant.status === 'low').length,
    out: variants.filter((variant) => variant.status === 'out').length,
    pending: variants.filter((variant) => variant.pending_demand_warning).length,
  }), [variants])

  const filteredVariants = useMemo(() => {
    const normalized = search.trim().toLocaleLowerCase('en-IN')
    const results = variants.filter((variant) => {
      if (activeFilter === 'low' && variant.status !== 'low') return false
      if (activeFilter === 'out' && variant.status !== 'out') return false
      if (activeFilter === 'pending' && !variant.pending_demand_warning) return false
      if (!normalized) return true
      return [variant.product_name, variant.variant_name, variant.sku ?? '']
        .some((value) => value.toLocaleLowerCase('en-IN').includes(normalized))
    })
    return results.sort((left, right) => {
      if (sortMode === 'available-asc') return left.available - right.available
      if (sortMode === 'available-desc') return right.available - left.available
      if (sortMode === 'on-hand-desc') return right.on_hand - left.on_hand
      if (sortMode === 'pending-desc') return right.pending_demand - left.pending_demand
      return left.product_name.localeCompare(right.product_name) || left.variant_name.localeCompare(right.variant_name)
    })
  }, [activeFilter, search, sortMode, variants])

  const totalPages = Math.max(1, Math.ceil(filteredVariants.length / PAGE_SIZE))
  const activePage = Math.min(page, totalPages)
  const visibleVariants = filteredVariants.slice((activePage - 1) * PAGE_SIZE, activePage * PAGE_SIZE)

  const loadVariantDetails = useCallback(async (variantId: string) => {
    setDetailLoading(true)
    setDetailError('')
    try {
      const response = await fetch(`/api/admin/inventory?variant_id=${encodeURIComponent(variantId)}`, { cache: 'no-store' })
      const result = await response.json() as VariantDetails & ApiError
      if (!response.ok || 'error' in result && result.error) {
        throw new Error(result.error ?? 'Could not load variant details.')
      }
      setDetail(result)
      setReorderInput(String(result.variant.reorder_at))
    } catch (error) {
      setDetailError(error instanceof Error ? error.message : 'Could not load variant details.')
    } finally {
      setDetailLoading(false)
    }
  }, [])

  const openVariant = useCallback((variant: InventoryVariant) => {
    setSelectedVariantId(variant.variant_id)
    setDetail(null)
    setDetailError('')
    void loadVariantDetails(variant.variant_id)
  }, [loadVariantDetails])

  const closeVariant = useCallback(() => {
    setSelectedVariantId(null)
    setDetail(null)
    setDetailError('')
  }, [])
  useDialogFocus(drawerRef, selectedVariantId !== null && !adjustOpen, closeVariant)

  const exportCsv = useCallback(() => {
    const headers = ['Product', 'Variant', 'SKU', 'On hand', 'Committed', 'Available', 'Pending demand', 'Reorder at', 'Status']
    const records = filteredVariants.map((variant) => [
      variant.product_name,
      variant.variant_name,
      variant.sku,
      variant.on_hand,
      variant.committed,
      variant.available,
      variant.pending_demand,
      variant.reorder_at,
      getStatusLabel(variant.status),
    ])
    const csv = [headers, ...records].map((row) => row.map(csvCell).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `fresh-ride-inventory-${new Date().toISOString().slice(0, 10)}.csv`
    anchor.click()
    URL.revokeObjectURL(url)
  }, [filteredVariants])

  const saveReorderLevel = async () => {
    if (!detail) return
    const reorderAt = Number(reorderInput)
    if (!Number.isInteger(reorderAt) || reorderAt < 0 || reorderAt > MAX_STOCK) {
      setReorderMessage('Enter a non-negative whole number.')
      return
    }
    setSavingReorder(true)
    setReorderMessage('')
    try {
      const response = await fetch('/api/admin/inventory', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ variant_id: detail.variant.variant_id, reorder_at: reorderAt }),
      })
      const result = await response.json() as { error?: string; reorder_at?: number }
      if (!response.ok || typeof result.reorder_at !== 'number') {
        throw new Error(result.error ?? 'Could not save reorder level.')
      }
      setReorderMessage('Reorder level saved.')
      await refreshSnapshot(true)
      await loadVariantDetails(detail.variant.variant_id)
    } catch (error) {
      setReorderMessage(error instanceof Error ? error.message : 'Could not save reorder level.')
    } finally {
      setSavingReorder(false)
    }
  }

  const onAdjustmentSaved = async () => {
    setAdjustOpen(false)
    await refreshSnapshot(true)
    if (selectedVariantId) await loadVariantDetails(selectedVariantId)
  }

  const activitySeries = snapshot.daily_movements.slice(-14).map((movement) => movement.units_moved)
  const periodDelta = snapshot.metrics.current_period_units - snapshot.metrics.previous_period_units
  const periodComparison = snapshot.metrics.previous_period_units > 0
    ? `${periodDelta >= 0 ? '+' : ''}${formatNumber(periodDelta)} units vs previous 14 days`
    : snapshot.metrics.current_period_units > 0 ? 'Movement tracking started recently' : 'No recorded movements yet'
  const ringSlices: HealthSlice[] = [
    { label: 'In stock', value: variants.filter((variant) => variant.status === 'in_stock').length, color: '#24804F' },
    { label: 'Low', value: filterCounts.low, color: '#D99A19' },
    { label: 'Out', value: filterCounts.out, color: '#C24145' },
  ]
  const needsAttention = variants
    .filter((variant) => variant.status !== 'in_stock')
    .sort((left, right) => left.available - right.available)
  const tableFilters: { id: StockFilter; label: string }[] = [
    { id: 'all', label: 'All stock' },
    { id: 'low', label: 'Low stock' },
    { id: 'out', label: 'Out of stock' },
    { id: 'pending', label: 'Pending demand' },
  ]

  const handleRowKeyDown = (event: KeyboardEvent<HTMLTableRowElement>, variant: InventoryVariant) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      openVariant(variant)
    }
  }

  return (
    <main className="min-w-0 p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-[1600px] space-y-6">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#4A7C59]">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EAF2EC]"><Boxes size={15} /></span>
              Store operations
            </div>
            <h1 className="font-serif text-3xl text-[#17232D] sm:text-4xl">Inventory</h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-600">A clear view of available stock, committed orders, and what needs attention.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <RealtimeBadge connected={connected} />
            <button
              type="button"
              onClick={() => void refreshSnapshot()}
              disabled={refreshing}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#D8E3DB] bg-white px-3 text-sm font-medium text-[#244C36] transition hover:bg-[#F5F8F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A4731] disabled:cursor-wait disabled:opacity-60"
            >
              <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} aria-hidden="true" />
              Refresh
            </button>
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#1A4731] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#286342] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A4731] focus-visible:ring-offset-2"
            >
              <Download size={15} aria-hidden="true" />
              Export CSV
            </button>
          </div>
        </header>

        {pageError && (
          <div role="alert" className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 sm:flex-row sm:items-center sm:justify-between">
            <span>{pageError}</span>
            <button type="button" onClick={() => void refreshSnapshot()} className="inline-flex min-h-9 items-center gap-2 self-start rounded-lg border border-rose-300 bg-white px-3 font-semibold hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 sm:self-auto">
              <RefreshCw size={14} aria-hidden="true" /> Retry
            </button>
          </div>
        )}

        <section aria-label="Inventory key metrics" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <StatCard label="Total units on hand" value={snapshot.metrics.total_units} icon={<Boxes size={18} />} tone="green" sparkline={activitySeries} comparison={periodComparison} delay={0} />
          <StatCard label="Committed" value={snapshot.metrics.committed_units} icon={<ArrowLeftRight size={18} />} tone="blue" sparkline={activitySeries} comparison={periodComparison} delay={40} />
          <StatCard label="Low stock" value={snapshot.metrics.low_stock_count} icon={<AlertTriangle size={18} />} tone="amber" sparkline={activitySeries} comparison={periodComparison} delay={80} onClick={() => { setPage(1); setActiveFilter('low'); tableRef.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }) }} />
          <StatCard label="Out of stock" value={snapshot.metrics.out_of_stock_count} icon={<Package size={18} />} tone="rose" sparkline={activitySeries} comparison={periodComparison} delay={120} onClick={() => { setPage(1); setActiveFilter('out'); tableRef.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }) }} />
        </section>

        <section aria-label="Stock health and movement" className="grid gap-4 xl:grid-cols-[0.9fr_1.5fr]">
          <article className="rounded-2xl border border-[#E2E9E4] bg-white p-5 shadow-[0_1px_2px_rgba(20,50,35,0.04)]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#183628]">Stock health</h2>
                <p className="mt-1 text-xs text-slate-500">Variant availability against reorder levels</p>
              </div>
              <span className="rounded-lg bg-[#F5F8F5] px-2.5 py-1.5 text-right">
                <span className="block text-[10px] uppercase tracking-wide text-slate-500">Retail value</span>
                <span className="text-sm font-semibold tabular-nums text-[#183628]">{formatPrice(snapshot.metrics.retail_value)}</span>
              </span>
            </div>
            <div className="mt-5">
              {variants.length ? <InventoryHealthRing slices={ringSlices} /> : (
                <div className="flex min-h-32 flex-col items-center justify-center text-center text-sm text-slate-500">
                  <Package size={25} className="mb-2 text-[#8FB99A]" aria-hidden="true" />
                  No variants to report yet.
                </div>
              )}
            </div>
          </article>

          <article className="rounded-2xl border border-[#E2E9E4] bg-white p-5 shadow-[0_1px_2px_rgba(20,50,35,0.04)]">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-[#183628]">Fastest-moving variants</h2>
                <p className="mt-1 text-xs text-slate-500">Units moved in the last 30 days · excludes opening balances</p>
              </div>
              <span className="hidden rounded-full bg-[#EEF5F0] px-2.5 py-1 text-xs font-medium text-[#1F4D3A] sm:inline-flex">30 days</span>
            </div>
            {snapshot.top_movers.length ? (
              <ol className="mt-5 space-y-3">
                {snapshot.top_movers.map((mover, index) => {
                  const max = Math.max(1, snapshot.top_movers[0]?.units_moved ?? 1)
                  const width = Math.max(3, (mover.units_moved / max) * 100)
                  return (
                    <li key={mover.variant_id} className="grid grid-cols-[1.4rem_minmax(0,1fr)_auto] items-center gap-3">
                      <span className="text-xs font-semibold tabular-nums text-slate-400">{String(index + 1).padStart(2, '0')}</span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[#183628]">{mover.product_name} <span className="font-normal text-slate-500">/ {mover.variant_name}</span></p>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                          <span className="block h-full rounded-full bg-gradient-to-r from-[#4A7C59] to-[#8FB99A] transition-[width] duration-200" style={{ width: `${width}%` }} />
                        </div>
                      </div>
                      <span className="text-sm font-semibold tabular-nums text-[#183628]">{formatNumber(mover.units_moved)} <span className="text-xs font-normal text-slate-500">units</span></span>
                    </li>
                  )
                })}
              </ol>
            ) : (
              <div className="mt-5 flex min-h-32 flex-col items-center justify-center text-center text-sm text-slate-500">
                <Sparkles size={24} className="mb-2 text-[#8FB99A]" aria-hidden="true" />
                Movement rankings will appear as stock activity is recorded.
              </div>
            )}
          </article>
        </section>

        <section ref={tableRef} aria-labelledby="stock-list-heading" className="scroll-mt-5 rounded-2xl border border-[#E2E9E4] bg-white shadow-[0_1px_2px_rgba(20,50,35,0.04)]">
          <div className="border-b border-[#E8EEE9] p-4 sm:p-5">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
              <div>
                <h2 id="stock-list-heading" className="text-lg font-semibold text-[#183628]">Variant stock</h2>
                <p className="mt-0.5 text-xs text-slate-500">{filteredVariants.length} variants · select a row for movements and controls</p>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <label className="relative block min-w-0 sm:w-72">
                  <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    ref={searchRef}
                    type="search"
                    value={search}
                    onChange={(event) => { setPage(1); setSearch(event.target.value) }}
                    placeholder="Search product or SKU"
                    aria-label="Search product name or SKU"
                    className="h-10 w-full rounded-xl border border-[#DCE5DE] bg-[#FBFCFB] pl-9 pr-14 text-sm text-[#183628] outline-none transition focus:border-[#4A7C59] focus:ring-2 focus:ring-[#4A7C59]/20"
                  />
                  <kbd className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] text-slate-400">/</kbd>
                </label>
                <label className="relative flex h-10 items-center gap-2 rounded-xl border border-[#DCE5DE] bg-white px-3 text-sm text-slate-600">
                  <SlidersHorizontal size={15} aria-hidden="true" />
                  <span className="sr-only">Sort variants</span>
                  <select value={sortMode} onChange={(event) => { setPage(1); setSortMode(event.target.value as SortMode) }} className="max-w-[9.5rem] appearance-none bg-transparent pr-5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[#1A4731]">
                    <option value="name">Name A–Z</option>
                    <option value="available-asc">Available: lowest</option>
                    <option value="available-desc">Available: highest</option>
                    <option value="on-hand-desc">On hand: highest</option>
                    <option value="pending-desc">Pending demand</option>
                  </select>
                  <ChevronDown size={14} aria-hidden="true" className="pointer-events-none absolute right-2" />
                </label>
              </div>
            </div>

            <div className="mt-4 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filter stock variants">
              {tableFilters.map((filter) => (
                <button
                  type="button"
                  key={filter.id}
                  onClick={() => { setPage(1); setActiveFilter(filter.id) }}
                  aria-pressed={activeFilter === filter.id}
                  className={`inline-flex min-h-9 shrink-0 items-center gap-2 rounded-full border px-3.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A4731] ${
                    activeFilter === filter.id
                      ? 'border-[#1A4731] bg-[#1A4731] text-white'
                      : 'border-[#DCE5DE] bg-white text-slate-600 hover:bg-[#F5F8F5]'
                  }`}
                >
                  {filter.label}
                  <span className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${activeFilter === filter.id ? 'bg-white/15' : 'bg-[#F1F4F2]'}`}>
                    {filterCounts[filter.id]}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {variants.length === 0 ? (
            <div className="px-5 py-14 text-center">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EEF5F0] text-[#4A7C59]"><Package size={27} /></span>
              <h3 className="mt-4 text-base font-semibold text-[#183628]">Your inventory is ready for its first product</h3>
              <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">Add a product and variant to start tracking available, committed, and pending units.</p>
              <Link href="/admin/products/new" className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#1A4731] px-4 text-sm font-semibold text-white hover:bg-[#286342] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A4731]">
                <Plus size={15} aria-hidden="true" /> Add product
              </Link>
            </div>
          ) : filteredVariants.length === 0 ? (
            <div className="px-5 py-14 text-center">
              <Search size={25} className="mx-auto text-slate-400" aria-hidden="true" />
              <h3 className="mt-3 text-sm font-semibold text-[#183628]">No variants match these filters</h3>
              <button type="button" onClick={() => { setPage(1); setSearch(''); setActiveFilter('all') }} className="mt-2 text-sm font-semibold text-[#1A4731] underline underline-offset-2">Clear filters</button>
            </div>
          ) : (
            <>
              <div className="hidden max-h-[620px] overflow-auto md:block">
                <table className="w-full min-w-[1050px] border-collapse text-left text-sm">
                  <caption className="sr-only">Stock by product variant. Press Enter or Space on a row to open details.</caption>
                  <thead className="sticky top-0 z-10 border-b border-[#E8EEE9] bg-[#F7F9F7] text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                    <tr>
                      <th scope="col" className="whitespace-nowrap px-4 py-3">#</th>
                      {['Product / variant', 'Stock level', 'On hand', 'Committed', 'Available', 'Pending', 'Reorder at', 'Status'].map((heading) => (
                        <th key={heading} scope="col" className="whitespace-nowrap px-4 py-3">{heading}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDF1EE]">
                    {visibleVariants.map((variant, index) => (
                      <tr
                        key={variant.variant_id}
                        tabIndex={0}
                        aria-label={`${variant.product_name}, ${variant.variant_name}. ${getStatusLabel(variant.status)}. Open variant details.`}
                        onClick={() => openVariant(variant)}
                        onKeyDown={(event) => handleRowKeyDown(event, variant)}
                        className={`cursor-pointer outline-none transition-colors hover:bg-[#F8FBF8] focus-visible:bg-[#F5F8F5] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#4A7C59] ${pulseId === variant.variant_id ? styles.rowPulse : ''}`}
                      >
                        <td className="px-4 py-3.5 text-xs tabular-nums text-slate-500">{(activePage - 1) * PAGE_SIZE + index + 1}</td>
                        <td className="px-4 py-3.5">
                          <div className="flex min-w-0 items-center gap-3">
                            <VariantThumbnail variant={variant} />
                            <span className="min-w-0">
                              <span className="block max-w-[14rem] truncate font-semibold text-[#183628]">{variant.product_name}</span>
                              <span className="mt-0.5 block max-w-[14rem] truncate text-xs text-slate-500">{variant.variant_name}{variant.sku ? ` · ${variant.sku}` : ''}</span>
                            </span>
                          </div>
                        </td>
                        <td className="w-[18rem] px-4 py-3.5"><StockBar variant={variant} /></td>
                        <td className="px-4 py-3.5 font-semibold tabular-nums text-[#183628]">{formatNumber(variant.on_hand)}</td>
                        <td className="px-4 py-3.5 tabular-nums text-slate-600">{formatNumber(variant.committed)}</td>
                        <td className="px-4 py-3.5 font-semibold tabular-nums text-[#183628]">{formatNumber(variant.available)}</td>
                        <td className="px-4 py-3.5 tabular-nums">
                          <span className={variant.pending_demand_warning ? 'font-semibold text-amber-800' : 'text-slate-600'}>{formatNumber(variant.pending_demand)}</span>
                          {variant.pending_demand_warning && <AlertTriangle size={13} className="ml-1 inline text-amber-700" aria-label="Pending demand exceeds available stock" />}
                        </td>
                        <td className="px-4 py-3.5 tabular-nums text-slate-600">{formatNumber(variant.reorder_at)}</td>
                        <td className="px-4 py-3.5"><StatusBadge status={variant.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="divide-y divide-[#E8EEE9] md:hidden">
                {visibleVariants.map((variant, index) => (
                  <button
                    key={variant.variant_id}
                    type="button"
                    onClick={() => openVariant(variant)}
                    className={`block w-full p-4 text-left transition-colors hover:bg-[#F8FBF8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#4A7C59] ${pulseId === variant.variant_id ? styles.rowPulse : ''}`}
                    aria-label={`Open inventory details for ${variant.product_name}, ${variant.variant_name}`}
                  >
                    <span className="mb-2 block text-[11px] font-medium tabular-nums text-slate-500">Record {(activePage - 1) * PAGE_SIZE + index + 1} of {filteredVariants.length}</span>
                    <span className="flex items-start gap-3">
                      <VariantThumbnail variant={variant} size={48} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-start justify-between gap-2">
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-semibold text-[#183628]">{variant.product_name}</span>
                            <span className="mt-0.5 block truncate text-xs text-slate-500">{variant.variant_name}{variant.sku ? ` · ${variant.sku}` : ''}</span>
                          </span>
                          <StatusBadge status={variant.status} />
                        </span>
                        <span className="mt-3 block"><StockBar variant={variant} /></span>
                      </span>
                    </span>
                    <span className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-[#EDF1EE] pt-3 text-xs">
                      <span className="flex justify-between gap-2"><span className="text-slate-500">On hand</span><strong className="tabular-nums text-[#183628]">{formatNumber(variant.on_hand)}</strong></span>
                      <span className="flex justify-between gap-2"><span className="text-slate-500">Committed</span><strong className="tabular-nums text-[#183628]">{formatNumber(variant.committed)}</strong></span>
                      <span className="flex justify-between gap-2"><span className="text-slate-500">Available</span><strong className="tabular-nums text-[#183628]">{formatNumber(variant.available)}</strong></span>
                      <span className="flex justify-between gap-2">
                        <span className="text-slate-500">Pending demand</span>
                        <strong className={`inline-flex items-center gap-1 tabular-nums ${variant.pending_demand_warning ? 'text-amber-800' : 'text-[#183628]'}`}>
                          {variant.pending_demand_warning && <AlertTriangle size={12} aria-label="Exceeds available stock" />}
                          {formatNumber(variant.pending_demand)}
                        </strong>
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}

          {filteredVariants.length > 0 && (
            <div className="flex flex-col gap-3 border-t border-[#E8EEE9] px-4 py-3 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
              <span>Showing {formatNumber((activePage - 1) * PAGE_SIZE + 1)}–{formatNumber(Math.min(activePage * PAGE_SIZE, filteredVariants.length))} of {formatNumber(filteredVariants.length)} variants</span>
              <div className="flex items-center gap-2 self-end sm:self-auto">
                <button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={activePage <= 1} className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[#DCE5DE] px-3 font-medium text-slate-700 hover:bg-[#F5F8F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A4731] disabled:cursor-not-allowed disabled:opacity-40"><ArrowUp size={13} className="-rotate-90" aria-hidden="true" /> Previous</button>
                <span aria-live="polite" className="min-w-16 text-center tabular-nums">Page {activePage} / {totalPages}</span>
                <button type="button" onClick={() => setPage((current) => Math.min(totalPages, current + 1))} disabled={activePage >= totalPages} className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[#DCE5DE] px-3 font-medium text-slate-700 hover:bg-[#F5F8F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A4731] disabled:cursor-not-allowed disabled:opacity-40">Next <ArrowDown size={13} className="-rotate-90" aria-hidden="true" /></button>
              </div>
            </div>
          )}
        </section>

        <section className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(18rem,0.8fr)]">
          <article className="rounded-2xl border border-[#E2E9E4] bg-white p-5 shadow-[0_1px_2px_rgba(20,50,35,0.04)]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#183628]">Recent stock activity</h2>
                <p className="mt-1 text-xs text-slate-500">Latest movements recorded in the ledger</p>
              </div>
              <Clock3 size={17} className="mt-0.5 text-slate-400" aria-hidden="true" />
            </div>
            {snapshot.recent_movements.length ? (
              <ul className="mt-4 divide-y divide-[#EDF1EE]">
                {snapshot.recent_movements.map((movement) => (
                  <li key={movement.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${movement.delta >= 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
                      {movement.delta >= 0 ? <ArrowDownRight aria-hidden="true" size={17} /> : <ArrowUpRight aria-hidden="true" size={17} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-[#183628]">{movement.product_name ?? 'Variant'} <span className="font-normal text-slate-500">· {movement.variant_name ?? 'Unavailable variant'}</span></span>
                      <span className="mt-0.5 block text-xs text-slate-500">{getMovementLabel(movement.reason)} · <RelativeTime value={movement.created_at} /></span>
                    </span>
                    <span className={`shrink-0 text-sm font-semibold tabular-nums ${movement.delta >= 0 ? 'text-emerald-800' : 'text-rose-800'}`}>{movement.delta > 0 ? '+' : ''}{formatNumber(movement.delta)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-6 rounded-xl border border-dashed border-[#D5E0D8] bg-[#FBFCFB] px-4 py-8 text-center text-sm text-slate-500">Stock movements will appear here as inventory changes.</p>
            )}
          </article>

          <div className="space-y-4">
            <article className="rounded-2xl border border-amber-200 bg-[#FFFCF5] p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-[#493812]">Needs attention</h2>
                  <p className="mt-1 text-xs text-[#806B3E]">Suggested reorder = (reorder level × 2) − available</p>
                </div>
                <AlertTriangle size={17} className="mt-0.5 text-amber-700" aria-hidden="true" />
              </div>
              {needsAttention.length ? (
                <ul className="mt-4 space-y-2.5">
                  {needsAttention.slice(0, 6).map((variant) => {
                    const suggested = Math.max(0, variant.reorder_at * 2 - variant.available)
                    return (
                      <li key={variant.variant_id} className="flex items-center justify-between gap-3 rounded-xl border border-amber-100 bg-white/80 px-3 py-2.5">
                        <button type="button" onClick={() => openVariant(variant)} className="min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-700">
                          <span className="block truncate text-sm font-medium text-[#493812]">{variant.product_name}</span>
                          <span className="block truncate text-xs text-slate-500">{variant.variant_name} · {variant.available} available · <RelativeTime value={variant.stock_updated_at} /></span>
                        </button>
                        <span className="shrink-0 text-right">
                          <span className="block text-[10px] uppercase tracking-wide text-slate-500">Suggested</span>
                          <span className="text-sm font-semibold tabular-nums text-[#493812]">{formatNumber(suggested)}</span>
                        </span>
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <p className="mt-5 rounded-xl border border-dashed border-amber-200 bg-white/60 px-3 py-5 text-center text-sm text-[#806B3E]">All variants are above their reorder levels.</p>
              )}
            </article>
          </div>
        </section>

        <section aria-labelledby="past-cancellations-heading" className="rounded-2xl border border-[#E2E9E4] bg-white p-5 shadow-[0_1px_2px_rgba(20,50,35,0.04)]">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 id="past-cancellations-heading" className="text-base font-semibold text-[#183628]">Review past cancellations</h2>
              <p className="mt-1 text-xs text-slate-500">Confirmed orders cancelled before the ledger tracked stock restoration.</p>
            </div>
            {snapshot.past_cancellations.length > 0 && <span className="w-fit rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-800">{snapshot.past_cancellations.length} item lines to review</span>}
          </div>
          <p className="mt-3 rounded-lg bg-[#F7F9F7] px-3 py-2 text-xs text-slate-600">This list is read-only. Verify the physical count before making a manual stock adjustment. No historical stock was changed automatically.</p>
          {snapshot.past_cancellations.length ? (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <caption className="sr-only">Previously confirmed cancellations with no matching stock restoration movement</caption>
                <thead className="text-[10px] uppercase tracking-wide text-slate-500">
                  <tr>{['#', 'Order', 'Product / variant', 'Quantity', 'Cancelled'].map((heading) => <th key={heading} scope="col" className="border-b border-[#E8EEE9] px-3 py-2">{heading}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-[#EDF1EE]">
                  {snapshot.past_cancellations.map((item, index) => (
                    <tr key={`${item.order_id}-${item.variant_id ?? item.variant_name}-${index}`}>
                      <td className="whitespace-nowrap px-3 py-3 text-xs tabular-nums text-slate-500">{index + 1}</td>
                      <td className="whitespace-nowrap px-3 py-3">
                        <Link href="/admin/orders" className="font-semibold text-[#1A4731] underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A4731]">
                          #{item.order_number}
                        </Link>
                        <span className="mt-0.5 block text-xs text-slate-500">{item.customer_name}</span>
                      </td>
                      <td className="px-3 py-3">
                        <span className="block font-medium text-[#183628]">{item.product_name}</span>
                        <span className="text-xs text-slate-500">{item.variant_name}{item.sku ? ` · ${item.sku}` : ''}</span>
                      </td>
                      <td className="px-3 py-3 font-semibold tabular-nums text-rose-800">{formatNumber(item.quantity)}</td>
                      <td className="whitespace-nowrap px-3 py-3 text-slate-600">{formatShortDate(item.cancelled_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mt-4 rounded-xl border border-dashed border-[#D5E0D8] px-4 py-7 text-center text-sm text-slate-500">No past confirmed cancellations are missing a restoration movement.</p>
          )}
        </section>
      </div>

      {selectedVariantId && (
        <>
          <button type="button" aria-label="Close variant details" onClick={closeVariant} className="fixed inset-0 z-40 bg-slate-950/25 backdrop-blur-[1px]" />
          <aside ref={drawerRef} role="dialog" aria-modal="true" aria-label="Variant inventory details" tabIndex={-1} className="fixed inset-x-0 bottom-0 z-50 max-h-[92dvh] overflow-y-auto rounded-t-3xl border border-[#DCE5DE] bg-[#FBFCFB] shadow-2xl transition-transform duration-200 motion-reduce:transition-none md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:w-[min(34rem,48vw)] md:rounded-none md:border-y-0 md:border-r-0 md:border-l">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#E2E9E4] bg-[#FBFCFB]/95 px-5 py-4 backdrop-blur">
              <div className="flex items-center gap-2">
                <span className="h-1.5 w-9 rounded-full bg-slate-300 md:hidden" aria-hidden="true" />
                <p className="text-sm font-semibold text-[#183628]">Variant details</p>
              </div>
              <button type="button" onClick={closeVariant} aria-label="Close variant details" className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A4731]"><X size={18} aria-hidden="true" /></button>
            </div>
            {detailLoading && !detail ? (
              <div className="space-y-4 p-5" aria-label="Loading variant details">
                <span className="block h-20 animate-pulse rounded-2xl bg-slate-200" />
                <span className="block h-36 animate-pulse rounded-2xl bg-slate-200" />
                <span className="block h-48 animate-pulse rounded-2xl bg-slate-200" />
              </div>
            ) : detailError ? (
              <div className="p-5">
                <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">{detailError}</div>
                <button type="button" onClick={() => void loadVariantDetails(selectedVariantId)} className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#DCE5DE] bg-white px-3 text-sm font-semibold text-[#1A4731] hover:bg-[#F5F8F5]"><RefreshCw size={14} /> Retry</button>
              </div>
            ) : detail ? (
              <div className="space-y-4 p-4 pb-8 sm:p-5">
                <section className="rounded-2xl border border-[#E2E9E4] bg-white p-4">
                  <div className="flex items-start gap-3">
                    <VariantThumbnail variant={detail.variant} size={58} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-semibold text-[#183628]">{detail.variant.product_name}</h2>
                        <StatusBadge status={detail.variant.status} />
                      </div>
                      <p className="mt-0.5 text-sm text-slate-500">{detail.variant.variant_name}{detail.variant.sku ? ` · ${detail.variant.sku}` : ''}</p>
                    </div>
                  </div>
                  <dl className="mt-4 grid grid-cols-2 gap-2">
                    {[
                      ['On hand', detail.variant.on_hand],
                      ['Available', detail.variant.available],
                      ['Committed', detail.variant.committed],
                      ['Pending demand', detail.variant.pending_demand],
                    ].map(([label, amount]) => (
                      <div key={label} className="rounded-xl bg-[#F7F9F7] p-3">
                        <dt className="text-[11px] text-slate-500">{label}</dt>
                        <dd className="mt-1 text-lg font-semibold tabular-nums text-[#183628]">{formatNumber(Number(amount))}</dd>
                      </div>
                    ))}
                  </dl>
                </section>

                <section className="rounded-2xl border border-[#E2E9E4] bg-white p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-[#183628]">Stock movement</h3>
                      <p className="mt-0.5 text-xs text-slate-500">Daily net units · last 30 days</p>
                    </div>
                    <span className="rounded-full bg-[#F1F4F2] px-2 py-1 text-[10px] text-slate-500">Ledger history</span>
                  </div>
                  <div className="mt-3">
                    <InventoryLineChart values={getMovementSeries(detail.movements)} label={`30-day stock movement for ${detail.variant.product_name}, ${detail.variant.variant_name}`} />
                  </div>
                </section>

                <section className="rounded-2xl border border-[#E2E9E4] bg-white p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-[#183628]">Reorder level</h3>
                      <p className="mt-0.5 text-xs text-slate-500">Low stock alert threshold</p>
                    </div>
                    <button type="button" onClick={() => setAdjustOpen(true)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#1A4731] px-3 text-xs font-semibold text-white hover:bg-[#286342] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A4731]"><ArrowLeftRight size={13} /> Adjust stock</button>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <label className="sr-only" htmlFor="inventory-reorder-level">Reorder level</label>
                    <input id="inventory-reorder-level" inputMode="numeric" type="number" min="0" max={MAX_STOCK} step="1" value={reorderInput} onChange={(event) => setReorderInput(event.target.value)} className="h-10 min-w-0 flex-1 rounded-lg border border-[#DCE5DE] px-3 text-sm tabular-nums outline-none focus:border-[#4A7C59] focus:ring-2 focus:ring-[#4A7C59]/20" />
                    <button type="button" onClick={() => void saveReorderLevel()} disabled={savingReorder} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#DCE5DE] bg-[#F7F9F7] px-3 text-sm font-semibold text-[#244C36] hover:bg-[#EEF5F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A4731] disabled:opacity-50">
                      {savingReorder ? <LoaderCircle size={14} className="animate-spin" /> : <Check size={14} />} Save
                    </button>
                  </div>
                  {reorderMessage && <p aria-live="polite" className={`mt-2 text-xs ${reorderMessage.includes('saved') ? 'text-emerald-800' : 'text-rose-700'}`}>{reorderMessage}</p>}
                </section>

                <section className="rounded-2xl border border-[#E2E9E4] bg-white p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-[#183628]">Movement timeline</h3>
                      <p className="mt-0.5 text-xs text-slate-500">Most recent 100 entries</p>
                    </div>
                    {detailLoading && <LoaderCircle size={15} className="animate-spin text-slate-400" aria-label="Refreshing details" />}
                  </div>
                  {detail.movements.length ? (
                    <ol className="mt-3 space-y-0">
                      {detail.movements.slice(0, 25).map((movement) => (
                        <li key={movement.id} className="relative flex gap-3 border-l border-[#DCE5DE] pb-4 pl-4 last:border-l-transparent last:pb-0">
                          <span className={`absolute -left-[5px] top-1 h-2.5 w-2.5 rounded-full ring-2 ring-white ${movement.delta >= 0 ? 'bg-emerald-500' : 'bg-rose-500'}`} aria-hidden="true" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-xs font-semibold text-[#183628]">{getMovementLabel(movement.reason)}</span>
                              <span className={`shrink-0 text-xs font-semibold tabular-nums ${movement.delta >= 0 ? 'text-emerald-800' : 'text-rose-800'}`}>{movement.delta > 0 ? '+' : ''}{formatNumber(movement.delta)}</span>
                            </div>
                            <p className="mt-0.5 text-[11px] text-slate-500">{formatNumber(movement.qty_before)} to {formatNumber(movement.qty_after)} · <RelativeTime value={movement.created_at} /> · {movement.actor_name ?? 'System'}</p>
                            {movement.note && <p className="mt-1 break-words text-xs text-slate-600">{movement.note}</p>}
                            {movement.order_number && (
                              <Link href="/admin/orders" className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-[#1A4731] underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A4731]">
                                Order #{movement.order_number}<ExternalLink size={11} aria-hidden="true" />
                              </Link>
                            )}
                          </div>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="mt-3 rounded-lg bg-[#F7F9F7] px-3 py-5 text-center text-xs text-slate-500">No movement history for this variant yet.</p>
                  )}
                  {detail.truncated && <p className="mt-3 text-[11px] text-slate-500">Showing the latest 100 movements.</p>}
                </section>
              </div>
            ) : null}
          </aside>
        </>
      )}

      {adjustOpen && detail && (
        <AdjustStockDialog
          variant={detail.variant}
          onClose={() => setAdjustOpen(false)}
          onSaved={onAdjustmentSaved}
        />
      )}
    </main>
  )
}

function getMovementSeries(movements: VariantMovement[]) {
  const cutoff = new Date()
  cutoff.setDate(cutoff.getDate() - 29)
  const byDay = new Map<string, number>()
  for (const movement of movements) {
    const date = movement.created_at.slice(0, 10)
    if (new Date(`${date}T00:00:00`) < cutoff) continue
    byDay.set(date, (byDay.get(date) ?? 0) + movement.delta)
  }
  return [...byDay.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([date, value]) => ({ date, value }))
}

function AdjustStockDialog({
  variant,
  onClose,
  onSaved,
}: {
  variant: InventoryVariant
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const dialogRef = useRef<HTMLElement>(null)
  const [direction, setDirection] = useState<'add' | 'remove'>('add')
  const [quantity, setQuantity] = useState(1)
  const [reason, setReason] = useState<(typeof REASONS)[number]['value']>(STOCK_ADJUSTMENT_REASONS.restock)
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  useDialogFocus(dialogRef, true, onClose)

  const delta = direction === 'add' ? quantity : -quantity
  const resultingAvailable = variant.available + delta
  const removalError = direction === 'remove' && quantity > variant.available
    ? `Only ${formatNumber(variant.available)} in stock, can't remove ${formatNumber(quantity)}.`
    : ''
  const overflowError = resultingAvailable > MAX_STOCK ? 'This quantity exceeds the maximum supported stock.' : ''

  const save = async () => {
    if (!Number.isInteger(quantity) || quantity <= 0 || removalError || overflowError) return
    setSaving(true)
    setError('')
    try {
      const response = await fetch('/api/admin/inventory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          variant_id: variant.variant_id,
          delta,
          reason,
          note: note.trim() || null,
        }),
      })
      const result = await response.json() as { success?: boolean; available?: number; error?: string }
      if (!response.ok || result.success !== true || typeof result.available !== 'number') {
        throw new Error(result.error ?? 'Could not adjust stock.')
      }
      await onSaved()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not adjust stock.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4">
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="adjust-stock-title"
        tabIndex={-1}
        className="w-full max-w-lg rounded-t-3xl border border-[#DCE5DE] bg-white p-5 shadow-2xl transition duration-200 motion-reduce:transition-none sm:rounded-2xl sm:p-6"
      >
        <header className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#4A7C59]">Inventory adjustment</p>
            <h2 id="adjust-stock-title" className="mt-1 text-xl font-semibold text-[#183628]">Adjust stock</h2>
            <p className="mt-1 text-sm text-slate-500">{variant.product_name} · {variant.variant_name}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close stock adjustment" className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A4731]"><X size={18} /></button>
        </header>

        <div className="mt-5 grid grid-cols-2 gap-2 rounded-xl bg-[#F5F8F5] p-1" role="group" aria-label="Adjustment direction">
          <button type="button" aria-pressed={direction === 'add'} onClick={() => setDirection('add')} className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-lg text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A4731] ${direction === 'add' ? 'bg-white text-[#1A4731] shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}><Plus size={15} /> Add stock</button>
          <button type="button" aria-pressed={direction === 'remove'} onClick={() => setDirection('remove')} className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-lg text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A4731] ${direction === 'remove' ? 'bg-white text-[#1A4731] shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}><Minus size={15} /> Remove stock</button>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="text-xs font-semibold text-slate-600">
            Quantity
            <span className="mt-1.5 flex h-11 items-center rounded-xl border border-[#DCE5DE]">
              <button type="button" aria-label="Decrease quantity" onClick={() => setQuantity((value) => Math.max(1, value - 1))} className="flex h-full w-11 items-center justify-center text-slate-500 hover:bg-[#F5F8F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1A4731]"><Minus size={14} /></button>
              <input autoFocus data-autofocus type="number" min="1" max={MAX_STOCK} step="1" value={quantity} onChange={(event) => setQuantity(Number(event.target.value))} className="h-full min-w-0 flex-1 text-center text-sm font-semibold tabular-nums text-[#183628] outline-none" />
              <button type="button" aria-label="Increase quantity" onClick={() => setQuantity((value) => Math.min(MAX_STOCK, value + 1))} className="flex h-full w-11 items-center justify-center text-slate-500 hover:bg-[#F5F8F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1A4731]"><Plus size={14} /></button>
            </span>
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Reason
            <select value={reason} onChange={(event) => setReason(event.target.value as (typeof REASONS)[number]['value'])} className="mt-1.5 h-11 w-full rounded-xl border border-[#DCE5DE] bg-white px-3 text-sm font-medium text-[#183628] outline-none focus:border-[#4A7C59] focus:ring-2 focus:ring-[#4A7C59]/20">
              {REASONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
        </div>

        <label className="mt-4 block text-xs font-semibold text-slate-600">
          Note <span className="font-normal text-slate-400">(optional)</span>
          <textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={1000} rows={2} placeholder="Add context for this adjustment" className="mt-1.5 w-full resize-y rounded-xl border border-[#DCE5DE] px-3 py-2.5 text-sm font-normal text-[#183628] outline-none placeholder:text-slate-400 focus:border-[#4A7C59] focus:ring-2 focus:ring-[#4A7C59]/20" />
        </label>

        <div className={`mt-4 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 ${removalError || overflowError ? 'border-rose-200 bg-rose-50' : 'border-[#DCE5DE] bg-[#F7F9F7]'}`}>
          <span>
            <span className="block text-[11px] font-medium text-slate-500">Available stock preview</span>
            <span className="mt-0.5 block text-sm font-semibold tabular-nums text-[#183628]">{formatNumber(variant.available)} <span className="mx-1 text-slate-400">→</span> {formatNumber(Math.max(0, resultingAvailable))}</span>
          </span>
          <span className={`text-xs font-semibold ${removalError || overflowError ? 'text-rose-800' : delta >= 0 ? 'text-emerald-800' : 'text-slate-600'}`}>{removalError || overflowError || `${delta > 0 ? '+' : ''}${formatNumber(delta)} units`}</span>
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-rose-800">{error}</p>}

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} disabled={saving} className="min-h-11 rounded-xl border border-[#DCE5DE] px-4 text-sm font-semibold text-slate-600 hover:bg-[#F7F9F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A4731] disabled:opacity-50">Cancel</button>
          <button type="button" onClick={() => void save()} disabled={saving || !Number.isInteger(quantity) || quantity <= 0 || Boolean(removalError || overflowError)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#1A4731] px-5 text-sm font-semibold text-white hover:bg-[#286342] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A4731] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50">
            {saving ? <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> : <Check size={15} aria-hidden="true" />}
            {saving ? 'Saving…' : 'Save adjustment'}
          </button>
        </div>
      </section>
    </div>
  )
}
