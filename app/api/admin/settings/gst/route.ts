import { NextResponse } from 'next/server'
import { checkAdminAccess } from '@/lib/admin/authorization'
import { createAdminClient } from '@/lib/supabase/admin'
import { gstSettingsSchema } from '@/lib/validations/schemas'

export async function PUT(request: Request) {
  const access = await checkAdminAccess('owner')
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 })
  }

  const parsed = gstSettingsSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Check the business and GST fields.', details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    )
  }

  const { shipping_gst_rate_percent, ...settings } = parsed.data
  const supabaseAdmin = createAdminClient()
  const { error: saveError } = await supabaseAdmin
    .from('gst_settings')
    .upsert(
      {
        ...settings,
        shipping_gst_rate_bps:
          shipping_gst_rate_percent === null ? null : Math.round(shipping_gst_rate_percent * 100),
        updated_by: access.userId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    )

  if (saveError) {
    console.error('Business and GST settings update failed:', saveError)
    return NextResponse.json({ error: 'Could not save business and GST settings.' }, { status: 500 })
  }

  const { error: activityError } = await supabaseAdmin.from('admin_activity_log').insert({
    actor_id: access.userId,
    action: 'updated',
    entity_type: 'gst_settings',
    entity_id: 'true',
    details: { fields: Object.keys(settings).filter((key) => key !== 'bank_details' && key !== 'logo_path') },
  })

  if (activityError) {
    console.error('GST settings activity log insert failed:', activityError)
    return NextResponse.json({ error: 'Settings were saved, but the activity log could not be recorded.' }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}
