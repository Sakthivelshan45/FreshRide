import { NextResponse } from 'next/server'
import { checkAdminAccess } from '@/lib/admin/authorization'
import { createAdminClient } from '@/lib/supabase/admin'
import { z } from 'zod'

export async function GET(request: Request) {
  const access = await checkAdminAccess('staff')
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status })
  }

  const searchParams = new URL(request.url).searchParams
  const rawLimit = searchParams.get('limit')
  const rawOffset = searchParams.get('offset')
  const limit = rawLimit === null ? 20 : Number(rawLimit)
  const offset = rawOffset === null ? 0 : Number(rawOffset)
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100 ||
      !Number.isSafeInteger(offset) || offset < 0 || offset > 1_000_000) {
    return NextResponse.json({ error: 'Invalid notification page.' }, { status: 400 })
  }

  const supabaseAdmin = createAdminClient()
  const [
    { data: notifications, count: totalCount, error },
    { count: unreadCount, error: countError },
  ] = await Promise.all([
    supabaseAdmin
      .from('admin_notifications')
      .select('id, kind, title, message, href, is_read, created_at', { count: 'exact' })
      .eq('recipient_id', access.userId)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(offset, offset + limit - 1),
    supabaseAdmin
      .from('admin_notifications')
      .select('id', { count: 'exact', head: true })
      .eq('recipient_id', access.userId)
      .eq('is_read', false),
  ])
  if (error || countError) {
    console.error('Admin notifications load failed:', error ?? countError)
    return NextResponse.json({ error: 'Could not load notifications.' }, { status: 500 })
  }
  return NextResponse.json({
    notifications: notifications ?? [],
    unread_count: unreadCount ?? 0,
    total_count: totalCount ?? 0,
    has_more: offset + (notifications?.length ?? 0) < (totalCount ?? 0),
  })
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
  const parsed = z.object({
    id: z.number().int().positive().optional(),
    mark_all_read: z.boolean().optional(),
  }).strict().refine((value) => value.id !== undefined || value.mark_all_read === true).safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: 'Select a notification to mark as read.' }, { status: 400 })

  const supabaseAdmin = createAdminClient()
  let query = supabaseAdmin
    .from('admin_notifications')
    .update({ is_read: true })
    .eq('recipient_id', access.userId)
    .eq('is_read', false)
  if (parsed.data.id !== undefined) query = query.eq('id', parsed.data.id)
  const { data, error } = await query.select('id')
  if (error) {
    console.error('Admin notification update failed:', error)
    return NextResponse.json({ error: 'Could not update notifications.' }, { status: 500 })
  }
  if (parsed.data.id !== undefined && !data?.length) {
    const { data: existing, error: lookupError } = await supabaseAdmin
      .from('admin_notifications')
      .select('id')
      .eq('recipient_id', access.userId)
      .eq('id', parsed.data.id)
      .maybeSingle()
    if (lookupError) {
      console.error('Admin notification existence check failed:', lookupError)
      return NextResponse.json({ error: 'Could not verify notification status.' }, { status: 500 })
    }
    if (!existing) return NextResponse.json({ error: 'Notification not found.' }, { status: 404 })
  }
  return NextResponse.json({ success: true })
}
