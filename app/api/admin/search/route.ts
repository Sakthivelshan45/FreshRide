import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

export async function GET(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('is_admin, is_active')
    .eq('id', user.id)
    .single()

  if (profileError) {
    console.error('Admin global search authorization failed:', profileError)
    return NextResponse.json({ error: 'Could not verify admin access.' }, { status: 500 })
  }
  if (!profile?.is_admin || !profile.is_active) return NextResponse.json({ error: 'Admin access required.' }, { status: 403 })

  const requestedTerm = request.nextUrl.searchParams.get('q')?.trim() ?? ''
  const term = requestedTerm.replace(/[%_*(),\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)
  if (term.length < 2) {
    return NextResponse.json({ error: 'Enter at least two characters to search.' }, { status: 400 })
  }

  const pattern = `%${term}%`
  const supabaseAdmin = createAdminClient()
  const [
    { data: ordersByNumber, error: orderNumberError },
    { data: ordersByName, error: orderNameError },
    { data: ordersByPhone, error: orderPhoneError },
    { data: products, error: productsError },
    { data: customersByName, error: customerNameError },
    { data: customersByPhone, error: customerPhoneError },
  ] = await Promise.all([
    supabaseAdmin
      .from('orders')
      .select('id, order_number, customer_name, customer_phone')
      .ilike('order_number', pattern)
      .order('created_at', { ascending: false })
      .limit(5),
    supabaseAdmin
      .from('orders')
      .select('id, order_number, customer_name, customer_phone')
      .ilike('customer_name', pattern)
      .order('created_at', { ascending: false })
      .limit(5),
    supabaseAdmin
      .from('orders')
      .select('id, order_number, customer_name, customer_phone')
      .ilike('customer_phone', pattern)
      .order('created_at', { ascending: false })
      .limit(5),
    supabaseAdmin
      .from('products')
      .select('id, name')
      .ilike('name', pattern)
      .order('name')
      .limit(5),
    supabaseAdmin
      .from('profiles')
      .select('id, full_name, phone')
      .ilike('full_name', pattern)
      .limit(5),
    supabaseAdmin
      .from('profiles')
      .select('id, full_name, phone')
      .ilike('phone', pattern)
      .limit(5),
  ])

  if (orderNumberError || orderNameError || orderPhoneError || productsError || customerNameError || customerPhoneError) {
    console.error('Admin global search failed:', {
      orderNumberError,
      orderNameError,
      orderPhoneError,
      productsError,
      customerNameError,
      customerPhoneError,
    })
    return NextResponse.json({ error: 'Search could not be completed.' }, { status: 500 })
  }

  const orderMap = new Map<string, NonNullable<typeof ordersByNumber>[number]>()
  for (const order of [...(ordersByNumber ?? []), ...(ordersByName ?? []), ...(ordersByPhone ?? [])]) {
    orderMap.set(order.id, order)
  }

  const customerMap = new Map<string, { id: string; full_name: string | null; phone: string | null }>()
  for (const customer of [...(customersByName ?? []), ...(customersByPhone ?? [])]) {
    customerMap.set(customer.id, customer)
  }

  return NextResponse.json({
    results: [
      ...[...orderMap.values()].slice(0, 5).map((order) => ({
        id: order.id,
        type: 'order' as const,
        title: order.order_number,
        detail: `${order.customer_name} · ${order.customer_phone}`,
        href: `/admin/orders?search=${encodeURIComponent(term)}`,
      })),
      ...(products ?? []).map((product) => ({
        id: product.id,
        type: 'product' as const,
        title: product.name,
        detail: 'Product',
        href: `/admin/products/${product.id}`,
      })),
      ...[...customerMap.values()].slice(0, 5).map((customer) => ({
        id: customer.id,
        type: 'customer' as const,
        title: customer.full_name || 'Unnamed customer',
        detail: customer.phone || 'Customer profile',
        href: `/admin/customers?search=${encodeURIComponent(term)}`,
      })),
    ],
  })
}
