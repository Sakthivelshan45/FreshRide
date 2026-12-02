import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { z } from 'zod'

const requestSchema = z.object({
  reason: z.string().trim().min(2).max(1000),
}).strict()

const orderIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!orderIdPattern.test(id)) {
    return NextResponse.json({ success: false, error: 'Invalid order.' }, { status: 400 })
  }

  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) {
    return NextResponse.json({ success: false, error: 'Please sign in to request a return.' }, { status: 401 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, error: 'Request body must be valid JSON.' }, { status: 400 })
  }
  const parsed = requestSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: 'Describe the issue in 2 to 1000 characters.' }, { status: 400 })
  }

  try {
    const supabaseAdmin = createAdminClient()
    const { data: order, error: orderError } = await supabaseAdmin
      .from('orders')
      .select('id')
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle()

    if (orderError) throw orderError
    if (!order) {
      return NextResponse.json({ success: false, error: 'Order not found.' }, { status: 404 })
    }

    const { data: refundId, error: refundError } = await supabaseAdmin.rpc('request_customer_order_refund', {
      p_order_id: id,
      p_customer_id: user.id,
      p_reason: parsed.data.reason,
    })
    if (refundError) {
      const expectedConflict = [
        'Return requests are only available after delivery',
        '7-day return window',
        'Only successfully paid online orders',
        'active refund request already exists',
        'no remaining refundable balance',
      ].some((message) => refundError.message.includes(message))
      if (expectedConflict) {
        return NextResponse.json({ success: false, error: refundError.message }, { status: 409 })
      }
      if (refundError.message.includes('Order not found')) {
        return NextResponse.json({ success: false, error: 'Order not found.' }, { status: 404 })
      }
      throw refundError
    }
    if (!refundId) {
      throw new Error('Refund request creation returned no record.')
    }

    return NextResponse.json({
      success: true,
      refund_id: refundId,
      message: 'Return request submitted. Our team will review it and update its status here.',
    })
  } catch (error) {
    console.error('Customer refund request failed:', error)
    return NextResponse.json(
      { success: false, error: 'Could not submit the return request. Please try again.' },
      { status: 500 }
    )
  }
}
