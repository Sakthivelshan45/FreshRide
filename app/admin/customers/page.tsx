import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { ArrowLeft } from 'lucide-react'
import CustomersTable, { type CustomerRow } from '@/components/admin/CustomersTable'
import { isRevenueOrder } from '@/lib/admin/dashboard-data'

export const metadata: Metadata = { title: 'Customers | Admin' }

export default async function AdminCustomersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = await searchParams
  const initialSearch = typeof params.search === 'string' ? params.search : ''
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/account/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('is_admin, is_active')
    .eq('id', user.id)
    .single()
  if (!profile?.is_admin || !profile.is_active) redirect('/account')

  const supabaseAdmin = createAdminClient()
  const { data: customers, error } = await supabaseAdmin
    .from('profiles')
    .select('id, full_name, phone, avatar_path, is_admin, is_active, gstin, customer_tags, created_at')
    .order('created_at', { ascending: false })

  if (error) {
    console.error('Admin customers query failed:', error)
    throw new Error('Could not load customers.')
  }

  const avatarPaths = customers.flatMap((customer) => customer.avatar_path ? [customer.avatar_path] : [])
  const avatarUrls = new Map<string, string>()
  if (avatarPaths.length > 0) {
    const { data: signedAvatars, error: avatarError } = await supabaseAdmin
      .storage
      .from('profile-avatars')
      .createSignedUrls(avatarPaths, 60 * 60)

    if (avatarError) {
      console.error('Admin customer avatar URL creation failed:', avatarError)
      throw new Error('Could not load customer photos.')
    }

    for (const avatar of signedAvatars) {
      if (avatar.error) {
        console.error(`Customer avatar URL creation failed for ${avatar.path ?? 'unknown profile'}:`, avatar.error)
      } else if (avatar.path && avatar.signedUrl) {
        avatarUrls.set(avatar.path, avatar.signedUrl)
      }
    }
  }

  const emails = new Map<string, string>()
  const authPageSize = 1000
  for (let page = 1; ; page += 1) {
    const { data, error: authError } = await supabaseAdmin.auth.admin.listUsers({
      page,
      perPage: authPageSize,
    })
    if (authError) {
      console.error('Admin customer email lookup failed:', authError)
      throw new Error('Could not load customer emails.')
    }

    for (const authUser of data.users) {
      if (authUser.email) emails.set(authUser.id, authUser.email)
    }
    if (data.users.length < authPageSize) break
  }

  const orderCounts = new Map<string, number>()
  const spendByCustomer = new Map<string, number>()
  const paidOrders: Array<{
    id: string
    user_id: string
    total: number
    status: string
    fulfillment_status: string
  }> = []
  const orderPageSize = 1000
  for (let offset = 0; ; offset += orderPageSize) {
    const { data: orders, error: ordersError } = await supabaseAdmin
      .from('orders')
      .select('id, user_id, total, status, fulfillment_status')
      .order('id')
      .range(offset, offset + orderPageSize - 1)

    if (ordersError) {
      console.error('Admin customer order lookup failed:', ordersError)
      throw new Error('Could not load customer order counts.')
    }

    for (const order of orders) {
      if (order.user_id) {
        orderCounts.set(order.user_id, (orderCounts.get(order.user_id) ?? 0) + 1)
        if (order.status === 'paid') {
          paidOrders.push({
            id: order.id,
            user_id: order.user_id,
            total: Number(order.total ?? 0),
            status: order.status,
            fulfillment_status: order.fulfillment_status,
          })
        }
      }
    }
    if (orders.length < orderPageSize) break
  }

  const paymentStatuses = new Map<string, string>()
  for (let offset = 0; offset < paidOrders.length; offset += 200) {
    const ids = paidOrders.slice(offset, offset + 200).map((order) => order.id)
    const { data: payments, error: paymentsError } = await supabaseAdmin
      .from('payments')
      .select('order_id, status, created_at')
      .in('order_id', ids)
      .order('created_at', { ascending: false })

    if (paymentsError) {
      console.error('Admin customer spending payment lookup failed:', paymentsError)
      throw new Error('Could not load customer spending totals.')
    }

    for (const payment of payments) {
      if (!paymentStatuses.has(payment.order_id)) paymentStatuses.set(payment.order_id, payment.status)
    }
  }

  for (const order of paidOrders) {
    if (isRevenueOrder(order, paymentStatuses.get(order.id))) {
      spendByCustomer.set(order.user_id, (spendByCustomer.get(order.user_id) ?? 0) + order.total)
    }
  }

  const customerRows: CustomerRow[] = customers.map((customer) => ({
    id: customer.id,
    full_name: customer.full_name,
    email: emails.get(customer.id) ?? null,
    avatar_url: customer.avatar_path ? avatarUrls.get(customer.avatar_path) ?? null : null,
    phone: customer.phone,
    orders: orderCounts.get(customer.id) ?? 0,
    total_spent: spendByCustomer.get(customer.id) ?? 0,
    is_admin: customer.is_admin,
    is_active: customer.is_active,
    gstin: customer.gstin,
    customer_tags: [
      ...(customer.customer_tags?.length ? customer.customer_tags : [customer.gstin ? 'B2B' : 'B2C']),
      ...((orderCounts.get(customer.id) ?? 0) > 1 ? ['repeat'] : []),
    ].filter((tag, index, tags) => tags.indexOf(tag) === index),
    created_at: customer.created_at,
  }))

  return (
    <div className="min-h-screen bg-light-bg px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-6 flex items-start justify-between gap-4">
          <div>
            <h1 className="font-serif text-2xl text-navy-dark sm:text-3xl">Customers</h1>
            <p className="mt-1 text-sm text-green-secondary">
              {customerRows.length.toLocaleString('en-IN')} registered {customerRows.length === 1 ? 'user' : 'users'}
            </p>
          </div>
          <Link
            href="/admin"
            aria-label="Back to dashboard"
            className="inline-flex shrink-0 items-center gap-1 rounded-md px-3 py-2 text-sm text-green-800 hover:bg-green-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary focus-visible:ring-offset-2"
          >
            <ArrowLeft aria-hidden="true" size={15} />
            <span className="hidden sm:inline">Dashboard</span>
          </Link>
        </div>
        <CustomersTable customers={customerRows} initialSearch={initialSearch} />
      </div>
    </div>
  )
}
