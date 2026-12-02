import { NextResponse } from 'next/server'
import { normalizeWhatsAppNumber } from '@/lib/store/whatsapp'
import { createAdminClient } from '@/lib/supabase/admin'

export async function GET() {
  const { data, error } = await createAdminClient()
    .from('business_settings')
    .select('notification_email, whatsapp_number')
    .eq('id', true)
    .maybeSingle()

  if (error) {
    console.error('Public store contact lookup failed:', error)
    return NextResponse.json({ error: 'Could not load store contact details.' }, { status: 500 })
  }

  const configuredNumber = data?.whatsapp_number?.trim()
  const whatsappNumber = configuredNumber ? normalizeWhatsAppNumber(configuredNumber) : null
  if (configuredNumber && !whatsappNumber) {
    console.error('The configured store WhatsApp number is invalid.')
    return NextResponse.json({ error: 'The configured store WhatsApp number is invalid.' }, { status: 500 })
  }

  return NextResponse.json(
    {
      email: data?.notification_email?.trim() || null,
      whatsapp_number: whatsappNumber,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}
