import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

const orderIdSchema = z.string().uuid()
const fulfillmentStatusSchema = z.enum(['confirmed', 'shipped', 'delivered'])
const nextStatusByCurrentStatus = {
  pending: 'confirmed',
  confirmed: 'shipped',
  processing: 'shipped',
  shipped: 'delivered',
} as const

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const parsedId = orderIdSchema.safeParse(id)
  if (!parsedId.success) {
    return NextResponse.json({ error: 'Invalid order ID.' }, { status: 400 })
  }

  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError) {
    console.error('Admin order status authentication failed:', authError)
    return NextResponse.json({ error: 'Could not verify admin access.' }, { status: 500 })
  }
  if (!user) return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('is_admin')
    .eq('id', user.id)
    .single()

  if (profileError) {
    console.error('Admin order status role lookup failed:', profileError)
    return NextResponse.json({ error: 'Could not verify admin access.' }, { status: 500 })
  }
  if (!profile?.is_admin) return NextResponse.json({ error: 'Forbidden.' }, { status: 403 })

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 })
  }

  const parsedBody = z.object({ fulfillment_status: fulfillmentStatusSchema }).strict().safeParse(body)
  if (!parsedBody.success) {
    return NextResponse.json({ error: 'Invalid fulfillment status.' }, { status: 400 })
  }

  const supabaseAdmin = createAdminClient()
  const { data: order, error: orderError } = await supabaseAdmin
    .from('orders')
    .select('fulfillment_status')
    .eq('id', parsedId.data)
    .maybeSingle()

  if (orderError) {
    console.error('Admin order status lookup failed:', orderError)
    return NextResponse.json({ error: 'Could not load this order.' }, { status: 500 })
  }
  if (!order) return NextResponse.json({ error: 'Order not found.' }, { status: 404 })

  const nextStatus = nextStatusByCurrentStatus[
    order.fulfillment_status as keyof typeof nextStatusByCurrentStatus
  ]
  if (nextStatus !== parsedBody.data.fulfillment_status) {
    return NextResponse.json({ error: 'This order has changed. Refresh and try again.' }, { status: 409 })
  }

  const { data: updatedOrder, error: updateError } = await supabaseAdmin
    .from('orders')
    .update({
      fulfillment_status: parsedBody.data.fulfillment_status,
      updated_at: new Date().toISOString(),
    })
    .eq('id', parsedId.data)
    .eq('fulfillment_status', order.fulfillment_status)
    .select('id, fulfillment_status')
    .maybeSingle()

  if (updateError) {
    console.error('Admin order status update failed:', updateError)
    return NextResponse.json({ error: 'Could not update this order.' }, { status: 500 })
  }
  if (!updatedOrder) {
    return NextResponse.json({ error: 'This order has changed. Refresh and try again.' }, { status: 409 })
  }

  return NextResponse.json({ success: true, fulfillment_status: updatedOrder.fulfillment_status })
}
