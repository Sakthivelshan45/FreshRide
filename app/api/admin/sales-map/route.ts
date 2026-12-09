import { NextResponse } from 'next/server'
import { checkAdminAccess } from '@/lib/admin/authorization'
import { getSalesMapDateRange, isSalesMapPeriod, type SalesMapOrder } from '@/lib/admin/sales-map'
import { createAdminClient } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

const PAGE_SIZE = 1000
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function GET(request: Request) {
  const access = await checkAdminAccess('staff')
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status })
  }

  const url = new URL(request.url)
  const requestedPeriod = url.searchParams.get('period') ?? '7d'
  if (!isSalesMapPeriod(requestedPeriod)) {
    return NextResponse.json({ error: 'Choose a valid sales map period.' }, { status: 400 })
  }

  const orderId = url.searchParams.get('orderId')
  if (orderId && !UUID_PATTERN.test(orderId)) {
    return NextResponse.json({ error: 'The order identifier is invalid.' }, { status: 400 })
  }

  const isOwner = access.role === 'owner'
  const range = getSalesMapDateRange(requestedPeriod)
  const supabaseAdmin = createAdminClient()
  const orders: SalesMapOrder[] = []

  const loadPage = async (offset: number) => {
    if (isOwner) {
      let query = supabaseAdmin
        .from('admin_sales_map_orders')
        .select('id, created_at, city, district, state, lat, lng, total_amount, units, order_type, products')
        .order('created_at', { ascending: false })
        .order('id', { ascending: true })
      if (range.start) query = query.gte('created_at', range.start)
      if (range.end) query = query.lt('created_at', range.end)
      if (orderId) query = query.eq('id', orderId)
      return query.range(offset, offset + PAGE_SIZE - 1)
    }

    let query = supabaseAdmin
      .from('admin_sales_map_orders')
      .select('id, created_at, city, district, state, lat, lng, units, order_type, products')
      .order('created_at', { ascending: false })
      .order('id', { ascending: true })
    if (range.start) query = query.gte('created_at', range.start)
    if (range.end) query = query.lt('created_at', range.end)
    if (orderId) query = query.eq('id', orderId)
    return query.range(offset, offset + PAGE_SIZE - 1)
  }

  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await loadPage(offset)
    if (error) {
      console.error('Admin sales map data load failed:', error)
      return NextResponse.json({ error: 'Could not load sales map data.' }, { status: 500 })
    }

    orders.push(...data)
    if (data.length < PAGE_SIZE || orderId) break
  }

  return NextResponse.json({ orders, role: access.role })
}
