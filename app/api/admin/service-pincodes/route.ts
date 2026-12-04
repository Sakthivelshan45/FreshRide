import { NextResponse } from 'next/server'
import { checkAdminAccess } from '@/lib/admin/authorization'
import { createAdminClient } from '@/lib/supabase/admin'
import { servicePincodeSchema } from '@/lib/validations/schemas'

export async function GET() {
  const access = await checkAdminAccess('staff')
  if (!access.authorized) return NextResponse.json({ error: access.message }, { status: access.status })

  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('service_pincodes')
    .select('pincode, min_days, max_days, active')
    .order('pincode')

  if (error) {
    console.error('Serviceable pincodes load failed:', error)
    return NextResponse.json({ error: 'Could not load serviceable pincodes.' }, { status: 500 })
  }

  return NextResponse.json({ pincodes: data })
}

export async function POST(request: Request) {
  const access = await checkAdminAccess('staff')
  if (!access.authorized) return NextResponse.json({ error: access.message }, { status: access.status })

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 })
  }

  const parsed = servicePincodeSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Enter a valid six-digit pincode and delivery-day range.' }, { status: 400 })
  }

  const supabase = createAdminClient()
  const { error } = await supabase.from('service_pincodes').insert(parsed.data)
  if (error) {
    if (error.code === '23505') {
      return NextResponse.json({ error: 'That pincode already exists. Edit its existing record instead.' }, { status: 409 })
    }
    console.error('Serviceable pincode creation failed:', error)
    return NextResponse.json({ error: 'Could not add the serviceable pincode.' }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}

export async function PATCH(request: Request) {
  const access = await checkAdminAccess('staff')
  if (!access.authorized) return NextResponse.json({ error: access.message }, { status: access.status })

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 })
  }

  const parsed = servicePincodeSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Enter a valid six-digit pincode and delivery-day range.' }, { status: 400 })
  }

  const { pincode, ...updates } = parsed.data
  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('service_pincodes')
    .update(updates)
    .eq('pincode', pincode)
    .select('pincode')
    .maybeSingle()

  if (error) {
    console.error('Serviceable pincode update failed:', error)
    return NextResponse.json({ error: 'Could not update the serviceable pincode.' }, { status: 500 })
  }
  if (!data) return NextResponse.json({ error: 'Pincode record not found.' }, { status: 404 })

  return NextResponse.json({ success: true })
}
