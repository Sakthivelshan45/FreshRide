import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { z } from 'zod'

const cancellationSchema = z.object({
  reason: z.string().trim().min(2).max(1000).optional(),
}).strict()

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return NextResponse.json({ success: false, error: 'Invalid order.' }, { status: 400 })
  }

  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) {
    return NextResponse.json({ success: false, error: 'Please sign in to cancel an order.' }, { status: 401 })
  }

  try {
    let reason: string | undefined
    try {
      const body = await _request.json().catch(() => ({}))
      const parsed = cancellationSchema.safeParse(body)
      if (!parsed.success) {
        return NextResponse.json({ success: false, error: 'Provide a valid cancellation reason.' }, { status: 400 })
      }
      reason = parsed.data.reason
    } catch {
      return NextResponse.json({ success: false, error: 'Request body must be valid JSON.' }, { status: 400 })
    }

    const supabaseAdmin = createAdminClient()
    const { data, error } = await supabaseAdmin.rpc('cancel_order_and_request_refund', {
      p_order_id: id,
      p_customer_id: user.id,
      p_reason: reason ?? null,
    })
    if (error) {
      if (error.message.includes('Order not found')) {
        return NextResponse.json({ success: false, error: 'Order not found.' }, { status: 404 })
      }
      if (
        error.message.includes('can no longer be cancelled') ||
        error.message.includes('Only paid online orders') ||
        error.message.includes('cancellation reason is required') ||
        error.message.includes('active refund request already exists') ||
        error.message.includes('no remaining refundable balance')
      ) {
        return NextResponse.json({ success: false, error: error.message }, { status: 409 })
      }
      throw error
    }
    if (!data?.length) throw new Error('Order cancellation returned no result.')

    return NextResponse.json({
      success: true,
      cancelled: !data[0].refund_id,
      message: data[0].refund_id
      ? 'Cancellation request submitted. An admin will review it before the order is cancelled.'
        : 'Order cancelled.',
    })
  } catch (error) {
    console.error('Order cancellation failed:', error)
    return NextResponse.json(
      { success: false, error: 'Could not cancel this order. Please try again.' },
      { status: 500 }
    )
  }
}
