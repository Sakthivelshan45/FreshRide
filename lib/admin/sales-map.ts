export type SalesMapPeriod = 'today' | '7d' | '30d' | 'all'
export type SalesMapOrderType = 'B2B' | 'B2C'
export type SalesMapOrder = {
  id: string
  created_at: string
  city: string | null
  district: string | null
  state: string | null
  lat: number | null
  lng: number | null
  total_amount?: number
  units: number
  order_type: SalesMapOrderType
  products: string | null
}

function getIndiaDate(now: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${values.year}-${values.month}-${values.day}`
}

function indiaMidnight(date: string) {
  return new Date(`${date}T00:00:00+05:30`).toISOString()
}

export function getSalesMapDateRange(period: SalesMapPeriod, now = new Date()) {
  if (period === 'all') return { start: null, end: null }

  const today = getIndiaDate(now)
  const endDate = new Date(`${today}T00:00:00Z`)
  endDate.setUTCDate(endDate.getUTCDate() + 1)

  if (period === 'today') {
    return { start: indiaMidnight(today), end: indiaMidnight(endDate.toISOString().slice(0, 10)) }
  }

  const startDate = new Date(`${today}T00:00:00Z`)
  startDate.setUTCDate(startDate.getUTCDate() - (period === '7d' ? 6 : 29))
  return {
    start: indiaMidnight(startDate.toISOString().slice(0, 10)),
    end: indiaMidnight(endDate.toISOString().slice(0, 10)),
  }
}

export function isSalesMapPeriod(value: string | null): value is SalesMapPeriod {
  return value === 'today' || value === '7d' || value === '30d' || value === 'all'
}

export function normalizeSalesMapState(value: string | null | undefined) {
  const normalized = value?.trim().toLocaleLowerCase('en-IN').replace(/&/g, 'and').replace(/[^a-z]/g, '') ?? ''
  if (normalized === 'nctofdelhi' || normalized === 'nationalcapitalterritoryofdelhi') return 'delhi'
  if (normalized === 'jammukashmir') return 'jammuandkashmir'
  if (normalized === 'pondicherry') return 'puducherry'
  if (normalized === 'orissa') return 'odisha'
  if (normalized === 'uttaranchal') return 'uttarakhand'
  if (normalized === 'dadraandnagarhaveli' || normalized === 'damananddiu') return 'dadraandnagarhavelianddamananddiu'
  return normalized
}
