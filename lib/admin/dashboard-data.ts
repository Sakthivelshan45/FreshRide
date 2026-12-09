export type DashboardPeriod = 'today' | '7d' | '30d' | '90d' | 'custom'

export type DashboardDateRange = {
  period: DashboardPeriod
  today: string
  from: string
  to: string
  startInclusive: string
  endExclusive: string
  previousStartInclusive: string
  previousEndExclusive: string
  dayCount: number
}

export type RevenueOrder = {
  id: string
  total: number
  status: string
  fulfillment_status: string
}

export type ProfitOrderItem = {
  variant_id: string | null
  quantity: number
  total_price: number
}

export function estimateGrossProfit(
  order: { subtotal: number; discount: number },
  items: ProfitOrderItem[],
  costsByVariant: ReadonlyMap<string, number>
) {
  let profit = 0
  let costedUnits = 0
  let totalUnits = 0

  for (const item of items) {
    totalUnits += item.quantity
    const unitCost = item.variant_id ? costsByVariant.get(item.variant_id) : undefined
    if (unitCost === undefined) continue

    costedUnits += item.quantity
    const discountShare = order.subtotal > 0
      ? order.discount * item.total_price / order.subtotal
      : 0
    profit += item.total_price - discountShare - unitCost * item.quantity
  }

  return { profit, costedUnits, totalUnits }
}

function isDateKey(value: string | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

function shiftDateKey(value: string, days: number) {
  const date = new Date(`${value}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

function dateKeyInIndia(date: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${values.year}-${values.month}-${values.day}`
}

function indiaMidnight(value: string) {
  return new Date(`${value}T00:00:00+05:30`).toISOString()
}

function dayDifference(start: string, end: string) {
  return Math.round(
    (new Date(`${end}T00:00:00Z`).getTime() - new Date(`${start}T00:00:00Z`).getTime()) /
      86_400_000
  ) + 1
}

export function getDashboardDateRange(
  requestedPeriod: string | undefined,
  requestedFrom: string | undefined,
  requestedTo: string | undefined,
  now = new Date()
): DashboardDateRange {
  const validPeriods: DashboardPeriod[] = ['today', '7d', '30d', '90d', 'custom']
  const period = validPeriods.includes(requestedPeriod as DashboardPeriod)
    ? requestedPeriod as DashboardPeriod
    : '30d'
  const today = dateKeyInIndia(now)

  let from: string
  let to = today
  if (
    period === 'custom' &&
    isDateKey(requestedFrom) &&
    isDateKey(requestedTo) &&
    requestedFrom <= requestedTo &&
    requestedTo <= today
  ) {
    from = requestedFrom
    to = requestedTo
  } else {
    const days = period === 'today' ? 1 : period === '7d' ? 7 : period === '90d' ? 90 : 30
    from = shiftDateKey(today, -(days - 1))
  }

  const dayCount = dayDifference(from, to)
  const previousTo = shiftDateKey(from, -1)
  const previousFrom = shiftDateKey(previousTo, -(dayCount - 1))

  return {
    period,
    today,
    from,
    to,
    startInclusive: indiaMidnight(from),
    endExclusive: indiaMidnight(shiftDateKey(to, 1)),
    previousStartInclusive: indiaMidnight(previousFrom),
    previousEndExclusive: indiaMidnight(from),
    dayCount,
  }
}

export function isRevenueOrder(
  order: RevenueOrder,
  paymentStatus: string | undefined
) {
  if (
    order.status !== 'paid' ||
    order.fulfillment_status === 'cancelled' ||
    order.fulfillment_status === 'refunded'
  ) {
    return false
  }

  return paymentStatus === undefined || paymentStatus === 'paid'
}

export function getPercentChange(current: number, previous: number) {
  if (previous === 0) return null
  return ((current - previous) / Math.abs(previous)) * 100
}
