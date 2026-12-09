import { NextResponse } from 'next/server'
import { z } from 'zod'
import { checkAdminAccess } from '@/lib/admin/authorization'
import { createAdminClient } from '@/lib/supabase/admin'

const orderIdSchema = z.string().uuid()

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const parsedId = orderIdSchema.safeParse(id)
  if (!parsedId.success) {
    return NextResponse.json({ error: 'Invalid order ID.' }, { status: 400 })
  }

  const access = await checkAdminAccess('staff')
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status })
  }

  const { data: status, error } = await createAdminClient().rpc('admin_mark_cod_order_paid', {
    p_order_id: parsedId.data,
    p_actor_id: access.userId,
  })

  if (error) {
    if (error.code === '42501') {
      return NextResponse.json({ error: 'Active admin access is required.' }, { status: 403 })
    }
    if (error.code === 'P0002') {
      return NextResponse.json({ error: 'Order not found.' }, { status: 404 })
    }
    if (error.code === 'P0001') {
      return NextResponse.json({ error: error.message }, { status: 409 })
    }
    console.error('COD payment status update failed:', error)
    return NextResponse.json({ error: 'Could not mark this COD order as paid.' }, { status: 500 })
  }

  if (status === 'already_paid') {
    return NextResponse.json({ error: 'This order is already paid. Refresh to see the latest status.' }, { status: 409 })
  }

  if (status !== 'paid') {
    console.error('COD payment update returned an unexpected status:', status)
    return NextResponse.json({ error: 'Could not mark this COD order as paid.' }, { status: 500 })
  }

  return NextResponse.json({ success: true, status })
}
