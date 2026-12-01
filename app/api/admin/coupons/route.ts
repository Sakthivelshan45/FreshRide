import { NextResponse } from 'next/server'
import { checkAdminAccess } from '@/lib/admin/authorization'
import { createAdminClient } from '@/lib/supabase/admin'
import type { Database } from '@/types/database'
import { z } from 'zod'

const couponSchema = z.object({
  code: z.string().trim().min(2).max(40).regex(/^[A-Za-z0-9_-]+$/).transform((value) => value.toUpperCase()),
  type: z.enum(['percent', 'fixed']),
  value: z.number().positive().max(100000000),
  min_order: z.number().nonnegative().nullable(),
  max_uses: z.number().int().positive().nullable(),
  expires_at: z.string().datetime().nullable(),
  is_active: z.boolean(),
}).strict().superRefine((coupon, context) => {
  if (coupon.type === 'percent' && coupon.value > 100) {
    context.addIssue({ code: 'custom', path: ['value'], message: 'Percentage discount cannot exceed 100%.' })
  }
})

const updateSchema = couponSchema.extend({ id: z.string().uuid() }).strict()

export async function GET() {
  const access = await checkAdminAccess('staff')
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status })
  }

  const { data: coupons, error } = await createAdminClient()
    .from('coupons')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) {
    console.error('Admin coupons load failed:', error)
    return NextResponse.json({ error: 'Could not load coupons.' }, { status: 500 })
  }
  return NextResponse.json({ coupons })
}

export async function POST(request: Request) {
  const access = await checkAdminAccess('staff')
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status })
  }
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 })
  }
  const parsed = couponSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid coupon details.' }, { status: 400 })
  }

  const supabaseAdmin = createAdminClient()
  const { data, error } = await supabaseAdmin
    .from('coupons')
    .insert(parsed.data)
    .select('*')
    .single()
  if (error) {
    if (error.code === '23505') return NextResponse.json({ error: 'That coupon code already exists.' }, { status: 409 })
    console.error('Admin coupon creation failed:', error)
    return NextResponse.json({ error: 'Could not create the coupon.' }, { status: 500 })
  }
  const { error: activityError } = await supabaseAdmin.from('admin_activity_log').insert({
    actor_id: access.userId,
    action: 'created',
    entity_type: 'coupon',
    entity_id: data.id,
    details: {
      code: data.code,
      type: data.type,
      value: data.value,
      is_active: data.is_active,
      min_order: data.min_order,
      max_uses: data.max_uses,
      expires_at: data.expires_at,
    },
  })
  if (activityError) {
    console.error('Coupon creation activity log insert failed:', activityError)
    return NextResponse.json({ error: 'Coupon created, but its activity could not be recorded.' }, { status: 500 })
  }
  return NextResponse.json({ coupon: data }, { status: 201 })
}

export async function PATCH(request: Request) {
  const access = await checkAdminAccess('staff')
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status })
  }
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 })
  }
  const parsed = updateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid coupon details.' }, { status: 400 })
  }

  const { id, ...values } = parsed.data
  const supabaseAdmin = createAdminClient()
  const { data, error } = await supabaseAdmin
    .from('coupons')
    .update(values as Database['public']['Tables']['coupons']['Update'])
    .eq('id', id)
    .select('*')
    .maybeSingle()
  if (error) {
    if (error.code === '23505') return NextResponse.json({ error: 'That coupon code already exists.' }, { status: 409 })
    console.error('Admin coupon update failed:', error)
    return NextResponse.json({ error: 'Could not update the coupon.' }, { status: 500 })
  }
  if (!data) return NextResponse.json({ error: 'Coupon not found.' }, { status: 404 })
  const { error: activityError } = await supabaseAdmin.from('admin_activity_log').insert({
    actor_id: access.userId,
    action: 'updated',
    entity_type: 'coupon',
    entity_id: data.id,
    details: {
      code: data.code,
      type: data.type,
      value: data.value,
      is_active: data.is_active,
      min_order: data.min_order,
      max_uses: data.max_uses,
      expires_at: data.expires_at,
    },
  })
  if (activityError) {
    console.error('Coupon update activity log insert failed:', activityError)
    return NextResponse.json({ error: 'Coupon updated, but its activity could not be recorded.' }, { status: 500 })
  }
  return NextResponse.json({ coupon: data })
}
