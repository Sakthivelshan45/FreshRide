import { NextResponse } from 'next/server'
import { checkAdminAccess } from '@/lib/admin/authorization'
import { createAdminClient } from '@/lib/supabase/admin'
import { z } from 'zod'

const paramsSchema = z.string().uuid()
const updateSchema = z.object({
  status: z.enum(['new', 'contacted', 'quoted', 'won', 'lost', 'converted', 'closed']),
  admin_notes: z.string().trim().max(5000).nullable(),
  follow_up_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  buyer_gstin: z.string().trim().toUpperCase().regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/).nullable(),
}).strict()

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = await checkAdminAccess('staff')
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status })
  }
  const { id } = await params
  const parsedId = paramsSchema.safeParse(id)
  if (!parsedId.success) return NextResponse.json({ error: 'Invalid enquiry ID.' }, { status: 400 })

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 })
  }
  const parsed = updateSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid enquiry details.' }, { status: 400 })
  if (parsed.data.follow_up_at) {
    const date = new Date(`${parsed.data.follow_up_at}T00:00:00.000Z`)
    if (Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== parsed.data.follow_up_at) {
      return NextResponse.json({ error: 'Follow-up date is invalid.' }, { status: 400 })
    }
  }

  const supabaseAdmin = createAdminClient()
  const { data: enquiry, error } = await supabaseAdmin
    .from('business_enquiries')
    .update({
      status: parsed.data.status,
      admin_notes: parsed.data.admin_notes || null,
      follow_up_at: parsed.data.follow_up_at,
      buyer_gstin: parsed.data.buyer_gstin,
    })
    .eq('id', parsedId.data)
    .select('*')
    .maybeSingle()
  if (error) {
    console.error('Business enquiry update failed:', error)
    return NextResponse.json({ error: 'Could not update this enquiry.' }, { status: 500 })
  }
  if (!enquiry) return NextResponse.json({ error: 'Enquiry not found.' }, { status: 404 })

  const { error: activityError } = await supabaseAdmin.from('admin_activity_log').insert({
    actor_id: access.userId,
    action: 'updated',
    entity_type: 'business_enquiry',
    entity_id: enquiry.id,
    details: { status: enquiry.status, follow_up_at: enquiry.follow_up_at },
  })
  if (activityError) {
    console.error('Enquiry activity log insert failed:', activityError)
    return NextResponse.json({ error: 'Enquiry updated, but its activity could not be recorded.' }, { status: 500 })
  }
  return NextResponse.json({ enquiry })
}
