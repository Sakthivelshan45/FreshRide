import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

const orderIdSchema = z.string().uuid()
const shipmentSchema = z.object({
  courier_name: z.string().trim().min(1).max(100),
  tracking_number: z.string().trim().min(1).max(120),
  tracking_url: z.string().trim().url().max(2048).refine((value) => /^https?:\/\//i.test(value)).nullable(),
  shipped_at: z.string().datetime(),
  estimated_delivery_at: z.string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine((value) => {
      const date = new Date(`${value}T00:00:00.000Z`)
      return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value
    })
    .nullable(),
}).strict()
const fulfillmentStatusSchema = z.union([
  z.object({ fulfillment_status: z.enum(['confirmed', 'delivered']) }).strict(),
  z.object({ fulfillment_status: z.literal('shipped'), ...shipmentSchema.shape }).strict(),
])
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
    .select('is_admin, is_active')
    .eq('id', user.id)
    .single()

  if (profileError) {
    console.error('Admin order status role lookup failed:', profileError)
    return NextResponse.json({ error: 'Could not verify admin access.' }, { status: 500 })
  }
  if (!profile?.is_admin || !profile.is_active) return NextResponse.json({ error: 'Forbidden.' }, { status: 403 })

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 })
  }

  const parsedBody = fulfillmentStatusSchema.safeParse(body)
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

  if (nextStatus === 'confirmed') {
    const { data: confirmedStatus, error: confirmError } = await supabaseAdmin.rpc(
      'confirm_order_and_decrement_stock',
      { p_order_id: parsedId.data, p_actor_id: user.id }
    )

    if (confirmError) {
      const message = confirmError.message
      if (
        message.includes('no longer pending') ||
        message.includes('Insufficient stock') ||
        message.includes('no linked variant') ||
        message.includes('no items to confirm')
      ) {
        return NextResponse.json({ error: message }, { status: 409 })
      }
      console.error('Admin order confirmation and stock update failed:', confirmError)
      return NextResponse.json({ error: 'Could not confirm this order.' }, { status: 500 })
    }
    if (confirmedStatus !== 'confirmed') {
      console.error('Admin order confirmation returned an unexpected result:', confirmedStatus)
      return NextResponse.json({ error: 'Could not confirm this order.' }, { status: 500 })
    }
    return NextResponse.json({ success: true, fulfillment_status: confirmedStatus })
  }

  const { data: updatedOrder, error: updateError } = await supabaseAdmin
    .from('orders')
    .update({
      fulfillment_status: parsedBody.data.fulfillment_status,
      ...(parsedBody.data.fulfillment_status === 'shipped' ? {
        courier_name: parsedBody.data.courier_name,
        tracking_number: parsedBody.data.tracking_number,
        tracking_url: parsedBody.data.tracking_url,
        shipped_at: parsedBody.data.shipped_at,
        estimated_delivery_at: parsedBody.data.estimated_delivery_at,
      } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq('id', parsedId.data)
    .eq('fulfillment_status', order.fulfillment_status)
    .select('id, fulfillment_status, courier_name, tracking_number, tracking_url, shipped_at, estimated_delivery_at')
    .maybeSingle()

  if (updateError) {
    console.error('Admin order status update failed:', updateError)
    return NextResponse.json({ error: 'Could not update this order.' }, { status: 500 })
  }
  if (!updatedOrder) {
    return NextResponse.json({ error: 'This order has changed. Refresh and try again.' }, { status: 409 })
  }

  const { error: activityError } = await supabaseAdmin.from('admin_activity_log').insert({
    actor_id: user.id,
    action: parsedBody.data.fulfillment_status,
    entity_type: 'order',
    entity_id: updatedOrder.id,
    details: {
      from_status: order.fulfillment_status,
      to_status: updatedOrder.fulfillment_status,
      ...(parsedBody.data.fulfillment_status === 'shipped'
        ? { courier_name: updatedOrder.courier_name, tracking_number: updatedOrder.tracking_number }
        : {}),
    },
  })

  if (activityError) {
    console.error('Order status activity log insert failed:', activityError)
    return NextResponse.json({ error: 'The order was updated, but its activity could not be recorded.' }, { status: 500 })
  }

  return NextResponse.json({
    success: true,
    fulfillment_status: updatedOrder.fulfillment_status,
    ...(updatedOrder.fulfillment_status === 'shipped' ? {
      shipment: {
        courier_name: updatedOrder.courier_name,
        tracking_number: updatedOrder.tracking_number,
        tracking_url: updatedOrder.tracking_url,
        shipped_at: updatedOrder.shipped_at,
        estimated_delivery_at: updatedOrder.estimated_delivery_at,
      },
    } : {}),
  })
}
