import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import PaymentsTable, { type AdminPaymentRow } from '@/components/admin/PaymentsTable'

export const metadata: Metadata = { title: 'Payments & Transactions | Admin' }

const PAGE_SIZE = 25
const PAYMENT_STATUSES = ['pending', 'paid', 'failed', 'refunded'] as const
type PaymentStatus = typeof PAYMENT_STATUSES[number]

function cleanSearch(value: string) {
  return value.replace(/[%_*(),\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)
}

export default async function AdminPaymentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = await searchParams
  const rawSearch = typeof params.search === 'string' ? params.search : ''
  const search = cleanSearch(rawSearch)
  const rawStatus = typeof params.status === 'string' ? params.status : 'all'
  const status = PAYMENT_STATUSES.includes(rawStatus as PaymentStatus) ? rawStatus as PaymentStatus : 'all'
  const rawPage = typeof params.page === 'string' ? Number(params.page) : 1
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/account/login')
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('is_admin, is_active')
    .eq('id', user.id)
    .single()
  if (profileError || !profile?.is_admin || !profile.is_active) redirect('/account')

  const supabaseAdmin = createAdminClient()
  let matchingOrderIds: string[] | null = null
  if (search) {
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(search)
    const [orderSearches, paymentSearches] = await Promise.all([
      uuid
        ? Promise.all([supabaseAdmin.from('orders').select('id').eq('id', search).limit(10)])
        : Promise.all([
            supabaseAdmin.from('orders').select('id').ilike('order_number', `%${search}%`).limit(1000),
            supabaseAdmin.from('orders').select('id').ilike('customer_name', `%${search}%`).limit(1000),
            supabaseAdmin.from('orders').select('id').ilike('customer_email', `%${search}%`).limit(1000),
            supabaseAdmin.from('orders').select('id').ilike('customer_phone', `%${search}%`).limit(1000),
          ]),
      uuid
        ? Promise.all([supabaseAdmin.from('payments').select('order_id').eq('id', search).limit(10)])
        : Promise.all([
            supabaseAdmin.from('payments').select('order_id').ilike('razorpay_order_id', `%${search}%`).limit(1000),
            supabaseAdmin.from('payments').select('order_id').ilike('razorpay_payment_id', `%${search}%`).limit(1000),
          ]),
    ])

    const searchError = [...orderSearches, ...paymentSearches].find((result) => result.error)?.error
    if (searchError) {
      console.error('Admin payment search failed:', searchError)
      throw new Error('Could not search payment records.')
    }

    matchingOrderIds = [...new Set([
      ...orderSearches.flatMap((result) => result.data ?? []).map((order) => order.id),
      ...paymentSearches.flatMap((result) => result.data ?? []).map((payment) => payment.order_id),
    ])]
  }

  const statusCounts: Record<string, number> = {}
  if (matchingOrderIds?.length === 0) {
    for (const paymentStatus of PAYMENT_STATUSES) statusCounts[paymentStatus] = 0
    return (
      <PaymentsTable
        payments={[]}
        total={0}
        page={1}
        pageSize={PAGE_SIZE}
        status={status}
        search={search}
        statusCounts={statusCounts}
      />
    )
  }

  const statusCountResults = await Promise.all(PAYMENT_STATUSES.map(async (paymentStatus) => {
    let query = supabaseAdmin
      .from('payments')
      .select('id', { count: 'exact', head: true })
      .eq('status', paymentStatus)
    if (matchingOrderIds) query = query.in('order_id', matchingOrderIds)
    const result = await query
    return { paymentStatus, ...result }
  }))

  for (const result of statusCountResults) {
    if (result.error) {
      console.error(`Admin payment status count failed for ${result.paymentStatus}:`, result.error)
      throw new Error('Could not load payment status totals.')
    }
    statusCounts[result.paymentStatus] = result.count ?? 0
  }

  let paymentQuery = supabaseAdmin
    .from('payments')
    .select('id, order_id, razorpay_order_id, razorpay_payment_id, amount, status, created_at', { count: 'exact' })
  if (status !== 'all') paymentQuery = paymentQuery.eq('status', status)
  if (matchingOrderIds !== null) paymentQuery = paymentQuery.in('order_id', matchingOrderIds)

  const { data: payments, count, error: paymentsError } = await paymentQuery
    .order('created_at', { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1)

  if (paymentsError) {
    console.error('Admin payments page load failed:', paymentsError)
    throw new Error('Could not load payment records.')
  }

  const orderIds = [...new Set((payments ?? []).map((payment) => payment.order_id))]
  const { data: orders, error: ordersError } = orderIds.length
    ? await supabaseAdmin
        .from('orders')
        .select('id, order_number, customer_name, payment_method')
        .in('id', orderIds)
    : { data: [], error: null }

  if (ordersError) {
    console.error('Admin payment order references load failed:', ordersError)
    throw new Error('Could not load payment order details.')
  }

  const orderById = new Map((orders ?? []).map((order) => [order.id, order]))
  const paymentRows: AdminPaymentRow[] = (payments ?? []).map((payment) => {
    const order = orderById.get(payment.order_id)
    return {
      id: payment.id,
      orderId: payment.order_id,
      orderNumber: order?.order_number ?? 'Order reference unavailable',
      customerName: order?.customer_name ?? 'Unknown customer',
      paymentMethod: order?.payment_method ?? 'razorpay',
      razorpayOrderId: payment.razorpay_order_id,
      transactionId: payment.razorpay_payment_id,
      amount: Number(payment.amount),
      status: payment.status,
      createdAt: payment.created_at,
    }
  })

  return (
    <PaymentsTable
      payments={paymentRows}
      total={count ?? 0}
      page={page}
      pageSize={PAGE_SIZE}
      status={status}
      search={search}
      statusCounts={statusCounts}
    />
  )
}
