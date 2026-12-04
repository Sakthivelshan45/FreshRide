import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { servicePincodeLookupSchema } from '@/lib/validations/schemas'

function getClientIdentifier(request: Request) {
  const realIp = request.headers.get('x-real-ip')?.trim()
  if (realIp && /^[0-9a-fA-F:.]{3,64}$/.test(realIp)) return realIp

  const forwardedIp = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  if (forwardedIp && /^[0-9a-fA-F:.]{3,64}$/.test(forwardedIp)) return forwardedIp

  return 'unknown'
}

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get('content-length') ?? 0)
  if (contentLength > 1024) {
    return NextResponse.json({ error: 'Request is too large.' }, { status: 413 })
  }

  const supabaseAdmin = createAdminClient()
  const { data: allowed, error: rateLimitError } = await supabaseAdmin.rpc(
    'consume_service_pincode_lookup',
    { p_identifier: getClientIdentifier(request) }
  )
  if (rateLimitError) {
    console.error('Pincode lookup rate limit failed:', rateLimitError)
    return NextResponse.json({ error: 'Pincode checking is temporarily unavailable.' }, { status: 503 })
  }
  if (!allowed) {
    return NextResponse.json(
      { error: 'Too many pincode checks. Please try again in a minute.' },
      { status: 429, headers: { 'Retry-After': '60' } }
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 })
  }

  const parsed = servicePincodeLookupSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Enter a valid six-digit pincode.' }, { status: 400 })
  }

  const { data, error } = await supabaseAdmin
    .from('service_pincodes')
    .select('min_days, max_days')
    .eq('pincode', parsed.data.pincode)
    .eq('active', true)
    .maybeSingle()

  if (error) {
    console.error('Serviceable pincode lookup failed:', error)
    return NextResponse.json({ error: 'Could not check delivery availability. Please try again later.' }, { status: 503 })
  }

  if (!data) {
    return NextResponse.json({
      serviceable: false,
      message: "We'll confirm delivery for your area after you order.",
    })
  }

  return NextResponse.json({
    serviceable: true,
    minDays: data.min_days,
    maxDays: data.max_days,
  })
}
