'use client'

import { geoMercator, geoPath } from 'd3-geo'
import { feature } from 'topojson-client'
import type { Feature, Geometry } from 'geojson'
import type { Topology } from 'topojson-specification'
import { useReducedMotion } from 'framer-motion'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { formatPrice } from '@/lib/utils/helpers'
import { normalizeSalesMapState, type SalesMapOrder } from '@/lib/admin/sales-map'

type StateFeature = Feature<Geometry, Record<string, unknown> | null>
type MapMetric = 'orders' | 'revenue' | 'units'
type MapView = 'pulses' | 'heatmap'
type ViewTransform = { x: number; y: number; zoom: number }
type MapPointer = { x: number; y: number }
type Gesture = {
  view: ViewTransform
  pointer: MapPointer
  initialDistance?: number
  initialMidpoint?: MapPointer
}
type SalesByState = { orders: number; revenue: number; units: number }
type SalesByCity = SalesByState & {
  key: string
  city: string
  state: string
  lat: number
  lng: number
  orderIds: string[]
}
type MapTooltip = { kind: 'state' | 'city'; name: string; orders: number; revenue: number }

const WIDTH = 960
const HEIGHT = 740
const DEFAULT_VIEW: ViewTransform = { x: 0, y: 0, zoom: 1 }
const STATE_COLORS = ['#E7F0E9', '#D0E2D4', '#AAC9B2', '#7EAD8D', '#4D8967', '#246443', '#174A32']

function getStateName(state: StateFeature) {
  const name = state.properties?.name
  return typeof name === 'string' ? name : 'Unknown state'
}

function valueFor(metric: MapMetric, data: SalesByState | undefined) {
  if (!data) return 0
  return metric === 'revenue' ? data.revenue : metric === 'units' ? data.units : data.orders
}

function shadeFor(value: number, max: number) {
  if (value <= 0) return '#F0F4F1'
  const fraction = max > 0 ? value / max : 0
  const index = Math.min(STATE_COLORS.length - 1, Math.max(1, Math.ceil(fraction * (STATE_COLORS.length - 1))))
  return STATE_COLORS[index]
}

function distance(first: MapPointer, second: MapPointer) {
  return Math.hypot(first.x - second.x, first.y - second.y)
}

function midpoint(first: MapPointer, second: MapPointer): MapPointer {
  return { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 }
}

function isTopology(value: unknown): value is Topology {
  if (!value || typeof value !== 'object') return false
  const topology = value as { type?: unknown; objects?: unknown; arcs?: unknown }
  return topology.type === 'Topology'
    && typeof topology.objects === 'object'
    && topology.objects !== null
    && Array.isArray(topology.arcs)
}

export default function SalesMapSvg({
  orders,
  metric,
  view,
  canViewRevenue,
  pulseOrderIds,
}: {
  orders: SalesMapOrder[]
  metric: MapMetric
  view: MapView
  canViewRevenue: boolean
  pulseOrderIds: Set<string>
}) {
  const prefersReducedMotion = useReducedMotion()
  const svgRef = useRef<SVGSVGElement>(null)
  const pointersRef = useRef(new Map<number, MapPointer>())
  const gestureRef = useRef<Gesture | null>(null)
  const [states, setStates] = useState<StateFeature[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)
  const [mapView, setMapView] = useState<ViewTransform>(DEFAULT_VIEW)
  const [tooltip, setTooltip] = useState<MapTooltip | null>(null)

  useEffect(() => {
    let active = true
    async function loadBoundaries() {
      try {
        const response = await fetch('/geo/india-states.topojson')
        if (!response.ok) throw new Error('India map boundaries could not be loaded.')
        const data: unknown = await response.json()
        if (!isTopology(data)) throw new Error('India map boundary data is invalid.')
        const collection = Object.values(data.objects).find((object) => object.type === 'GeometryCollection')
        if (!collection) throw new Error('The India map does not contain state boundaries.')
        const result = feature(data, collection)
        const features = result.type === 'FeatureCollection' ? result.features : [result]
        if (!active) return
        setStates(features as StateFeature[])
      } catch (error) {
        if (!active) return
        console.error('India sales map boundary load failed:', error)
        setLoadError(error instanceof Error ? error.message : 'India map boundaries could not be loaded.')
      }
    }

    void loadBoundaries()
    return () => { active = false }
  }, [])

  const salesByState = useMemo(() => {
    const totals = new Map<string, SalesByState>()
    for (const order of orders) {
      const key = normalizeSalesMapState(order.state)
      if (!key) continue
      const total = totals.get(key) ?? { orders: 0, revenue: 0, units: 0 }
      total.orders += 1
      total.revenue += order.total_amount ?? 0
      total.units += order.units
      totals.set(key, total)
    }
    return totals
  }, [orders])

  const cities = useMemo(() => {
    const totals = new Map<string, SalesByCity>()
    for (const order of orders) {
      if (order.lat === null || order.lng === null || !order.state) continue
      const stateKey = normalizeSalesMapState(order.state)
      const city = order.city?.trim() || `${order.state} area`
      const cityKey = city.toLocaleLowerCase('en-IN')
      const key = `${stateKey}:${cityKey}`
      const total = totals.get(key) ?? {
        key,
        city,
        state: order.state,
        lat: 0,
        lng: 0,
        orders: 0,
        revenue: 0,
        units: 0,
        orderIds: [],
      }
      total.orders += 1
      total.revenue += order.total_amount ?? 0
      total.units += order.units
      total.lat += order.lat
      total.lng += order.lng
      total.orderIds.push(order.id)
      totals.set(key, total)
    }
    return [...totals.values()].map((city) => ({
      ...city,
      lat: city.lat / city.orders,
      lng: city.lng / city.orders,
    }))
  }, [orders])

  const projection = useMemo(() => {
    if (states.length === 0) return null
    return geoMercator().fitExtent(
      [[48, 32], [WIDTH - 48, HEIGHT - 32]],
      { type: 'FeatureCollection', features: states }
    )
  }, [states])
  const pathGenerator = useMemo(() => projection ? geoPath(projection) : null, [projection])
  const maxStateValue = Math.max(...[...salesByState.values()].map((state) => valueFor(metric, state)), 0)

  const getMapPoint = useCallback((event: React.PointerEvent): MapPointer => {
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0 }
    return {
      x: (event.clientX - rect.left) * WIDTH / rect.width,
      y: (event.clientY - rect.top) * HEIGHT / rect.height,
    }
  }, [])

  const onPointerDown = useCallback((event: React.PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    const pointer = getMapPoint(event)
    const pointers = pointersRef.current
    pointers.set(event.pointerId, pointer)
    if (pointers.size === 1) {
      gestureRef.current = { view: mapView, pointer }
      return
    }
    const entries = [...pointers.values()]
    gestureRef.current = {
      view: mapView,
      pointer,
      initialDistance: distance(entries[0], entries[1]),
      initialMidpoint: midpoint(entries[0], entries[1]),
    }
  }, [getMapPoint, mapView])

  const onPointerMove = useCallback((event: React.PointerEvent<SVGSVGElement>) => {
    const pointers = pointersRef.current
    if (!pointers.has(event.pointerId)) return
    pointers.set(event.pointerId, getMapPoint(event))
    const gesture = gestureRef.current
    if (!gesture) return

    if (pointers.size >= 2 && gesture.initialDistance && gesture.initialMidpoint) {
      const entries = [...pointers.values()]
      const zoom = Math.min(5, Math.max(1, gesture.view.zoom * distance(entries[0], entries[1]) / gesture.initialDistance))
      const center = midpoint(entries[0], entries[1])
      const anchorX = (gesture.initialMidpoint.x - gesture.view.x) / gesture.view.zoom
      const anchorY = (gesture.initialMidpoint.y - gesture.view.y) / gesture.view.zoom
      setMapView({ x: center.x - anchorX * zoom, y: center.y - anchorY * zoom, zoom })
      return
    }

    const current = pointers.get(event.pointerId)
    if (current) {
      setMapView({
        ...gesture.view,
        x: gesture.view.x + current.x - gesture.pointer.x,
        y: gesture.view.y + current.y - gesture.pointer.y,
      })
    }
  }, [getMapPoint])

  const onPointerUp = useCallback((event: React.PointerEvent<SVGSVGElement>) => {
    pointersRef.current.delete(event.pointerId)
    const remaining = [...pointersRef.current.values()]
    gestureRef.current = remaining.length === 1
      ? { view: mapView, pointer: remaining[0] }
      : null
  }, [mapView])

  const changeZoom = (direction: 1 | -1) => {
    const zoom = Math.min(5, Math.max(1, mapView.zoom * (direction > 0 ? 1.25 : 0.8)))
    const centerX = WIDTH / 2
    const centerY = HEIGHT / 2
    const anchorX = (centerX - mapView.x) / mapView.zoom
    const anchorY = (centerY - mapView.y) / mapView.zoom
    setMapView({ x: centerX - anchorX * zoom, y: centerY - anchorY * zoom, zoom })
  }

  const describeTooltip = (next: MapTooltip) => {
    setTooltip(next)
  }

  if (loadError) {
    return <div role="alert" className="flex h-[420px] items-center justify-center px-6 text-center text-sm text-rose-800 sm:h-[520px]">{loadError}</div>
  }

  const stateTooltip = (state: StateFeature) => {
    const name = getStateName(state)
    const totals = salesByState.get(normalizeSalesMapState(name))
    describeTooltip({ kind: 'state', name, orders: totals?.orders ?? 0, revenue: totals?.revenue ?? 0 })
  }

  return (
    <div className="relative">
      <div className="absolute right-2 top-2 z-10 flex items-center gap-1 rounded-lg border border-[#D8E2DB] bg-white/95 p-1 shadow-sm sm:right-4 sm:top-4">
        <button type="button" onClick={() => changeZoom(-1)} aria-label="Zoom out" className="flex h-8 w-8 items-center justify-center rounded-md text-[#1F4D3A] hover:bg-[#F0F5F1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52]">−</button>
        <button type="button" onClick={() => setMapView(DEFAULT_VIEW)} aria-label="Reset map view" className="rounded-md px-2 py-1.5 text-[11px] font-semibold text-[#1F4D3A] hover:bg-[#F0F5F1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52]">Reset view</button>
        <button type="button" onClick={() => changeZoom(1)} aria-label="Zoom in" className="flex h-8 w-8 items-center justify-center rounded-md text-[#1F4D3A] hover:bg-[#F0F5F1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52]">+</button>
      </div>

      {tooltip && (
        <div aria-live="polite" className="pointer-events-none absolute left-3 top-3 z-10 max-w-[min(70%,22rem)] rounded-lg border border-[#D8E2DB] bg-white/95 px-3 py-2 shadow-md sm:left-4 sm:top-4">
          <p className="truncate text-xs font-semibold text-[#183628]">{tooltip.name}</p>
          <p className="mt-0.5 text-[11px] text-slate-600">{tooltip.orders.toLocaleString('en-IN')} {tooltip.orders === 1 ? 'order' : 'orders'}</p>
          {canViewRevenue && <p className="text-[11px] font-medium tabular-nums text-[#1F4D3A]">{formatPrice(tooltip.revenue)}</p>}
        </div>
      )}

      <svg
        ref={svgRef}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="group"
        aria-label="Interactive sales map of India. Use the zoom controls or pinch to zoom, and drag to pan."
        className="h-[420px] w-full cursor-grab touch-none select-none active:cursor-grabbing sm:h-[520px]"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <rect width={WIDTH} height={HEIGHT} fill="#F7F9F7" rx="14" />
        {states.length === 0 ? (
          <text x={WIDTH / 2} y={HEIGHT / 2} textAnchor="middle" fill="#64736A" fontSize="16">Loading map boundaries…</text>
        ) : (
          <g transform={`translate(${mapView.x} ${mapView.y}) scale(${mapView.zoom})`}>
            {states.map((state) => {
              const name = getStateName(state)
              const stats = salesByState.get(normalizeSalesMapState(name))
              const stateValue = valueFor(metric, stats)
              return (
                <path
                  key={String(state.properties?.slug ?? name)}
                  d={pathGenerator?.(state) ?? ''}
                  fill={shadeFor(stateValue, maxStateValue)}
                  stroke="#8BA392"
                  strokeWidth={0.75 / mapView.zoom}
                  vectorEffect="non-scaling-stroke"
                  role="button"
                  tabIndex={0}
                  aria-label={`${name}: ${stats?.orders ?? 0} paid orders${canViewRevenue ? `, ${formatPrice(stats?.revenue ?? 0)} revenue` : ''}`}
                  onFocus={() => stateTooltip(state)}
                  onBlur={() => setTooltip(null)}
                  onMouseEnter={() => stateTooltip(state)}
                  onMouseLeave={() => setTooltip(null)}
                  onClick={() => stateTooltip(state)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      stateTooltip(state)
                    }
                  }}
                  className="outline-none focus-visible:stroke-[#183628] focus-visible:stroke-[2.5]"
                >
                  <title>{`${name} · ${stats?.orders ?? 0} orders`}</title>
                </path>
              )
            })}

            {cities.map((city) => {
              const point = projection?.([city.lng, city.lat])
              if (!point) return null
              const radius = Math.min(14, 4.5 + Math.sqrt(city.orders) * 2.2)
              const isPulsing = view === 'pulses' && !prefersReducedMotion && city.orderIds.some((id) => pulseOrderIds.has(id))
              const details: MapTooltip = {
                kind: 'city',
                name: `${city.city}, ${city.state}`,
                orders: city.orders,
                revenue: city.revenue,
              }
              const accessibleLabel = `${city.city}, ${city.state}: ${city.orders} paid orders${canViewRevenue ? `, ${formatPrice(city.revenue)} revenue` : ''}`
              return (
                <g
                  key={city.key}
                  role="button"
                  tabIndex={0}
                  aria-label={accessibleLabel}
                  className="cursor-pointer outline-none"
                  onMouseEnter={() => setTooltip(details)}
                  onMouseLeave={() => setTooltip(null)}
                  onFocus={() => setTooltip(details)}
                  onBlur={() => setTooltip(null)}
                  onClick={() => setTooltip(details)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      setTooltip(details)
                    }
                  }}
                  focusable="true"
                >
                  {isPulsing && (
                    <circle
                      className="sales-map-ripple"
                      cx={point[0]}
                      cy={point[1]}
                      r={radius}
                      fill="none"
                      stroke="#2F6B52"
                      strokeWidth={2 / mapView.zoom}
                    />
                  )}
                  {view === 'heatmap' && (
                    <circle
                      cx={point[0]}
                      cy={point[1]}
                      r={radius * 1.9}
                      fill="#DB8A3B"
                      fillOpacity={0.14}
                      pointerEvents="none"
                    />
                  )}
                  <circle
                    cx={point[0]}
                    cy={point[1]}
                    r={radius / mapView.zoom}
                    fill={view === 'heatmap' ? '#C9782F' : '#1F4D3A'}
                    stroke="white"
                    strokeWidth={2 / mapView.zoom}
                    className="transition-colors focus-visible:stroke-[#183628]"
                  />
                </g>
              )
            })}
          </g>
        )}
      </svg>
      <p className="mt-2 px-2 text-center text-[10px] text-slate-500 sm:text-left">
        {states.length ? 'Select a state or city marker to see its sales.' : 'Preparing the map…'}
      </p>
    </div>
  )
}
