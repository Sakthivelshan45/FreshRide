import { NextResponse } from 'next/server'
import { checkAdminAccess } from '@/lib/admin/authorization'
import { createAdminClient } from '@/lib/supabase/admin'
import { normalizeWhatsAppNumber } from '@/lib/store/whatsapp'
import type { Json } from '@/types/database'
import { z } from 'zod'

const settingsSchema = z.object({
  store_name: z.string().trim().min(1).max(120),
  notification_email: z.string().trim().email().nullable(),
  whatsapp_number: z.string().trim().max(30).nullable(),
  standard_fee_paise: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  free_shipping_threshold_paise: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
}).strict()

export async function GET() {
  const access = await checkAdminAccess('owner')
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status })
  }

  const { data, error } = await createAdminClient()
    .from('business_settings')
    .select('*')
    .eq('id', true)
    .maybeSingle()
  if (error) {
    console.error('Business settings load failed:', error)
    return NextResponse.json({ error: 'Could not load store settings. Confirm migration 013 has been applied.' }, { status: 500 })
  }

  const rates = data?.shipping_rates
  const shippingRates = typeof rates === 'object' && rates !== null && !Array.isArray(rates) ? rates : {}
  const fee = shippingRates.standard_fee_paise
  const threshold = shippingRates.free_shipping_threshold_paise
  return NextResponse.json({
    settings: {
      store_name: data?.store_name ?? 'Butterfly Fresh Ride',
      notification_email: data?.notification_email ?? '',
      whatsapp_number: data?.whatsapp_number ?? '',
      standard_fee_paise: typeof fee === 'number' && Number.isSafeInteger(fee) ? fee : 9900,
      free_shipping_threshold_paise: typeof threshold === 'number' && Number.isSafeInteger(threshold) ? threshold : 99900,
    },
  })
}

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
  const parsed = settingsSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid store settings.' }, { status: 400 })
  if (parsed.data.whatsapp_number && !normalizeWhatsAppNumber(parsed.data.whatsapp_number)) {
    return NextResponse.json({
      error: 'Enter a 10-digit Indian number or an international number with its country code.',
    }, { status: 400 })
  }

  const supabaseAdmin = createAdminClient()
  const { data, error } = await supabaseAdmin
    .from('business_settings')
    .upsert({
      id: true,
      store_name: parsed.data.store_name,
      notification_email: parsed.data.notification_email || null,
      whatsapp_number: parsed.data.whatsapp_number || null,
      shipping_rates: {
        standard_fee_paise: parsed.data.standard_fee_paise,
        free_shipping_threshold_paise: parsed.data.free_shipping_threshold_paise,
      } as Json,
      updated_by: access.userId,
      updated_at: new Date().toISOString(),
    })
    .select('*')
    .single()
  if (error) {
    console.error('Business settings update failed:', error)
    return NextResponse.json({ error: 'Could not save store settings.' }, { status: 500 })
  }

  const { error: activityError } = await supabaseAdmin.from('admin_activity_log').insert({
    actor_id: access.userId,
    action: 'updated',
    entity_type: 'business_settings',
    entity_id: 'store',
    details: {
      store_name: data.store_name,
      notification_email: data.notification_email,
      whatsapp_number: data.whatsapp_number,
      shipping_rates: data.shipping_rates,
    },
  })
  if (activityError) {
    console.error('Store settings activity log insert failed:', activityError)
    return NextResponse.json({ error: 'Settings saved, but the activity could not be recorded.' }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}
