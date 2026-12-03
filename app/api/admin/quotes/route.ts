import { NextResponse } from 'next/server'
import { checkAdminAccess } from '@/lib/admin/authorization'
import { createAdminClient } from '@/lib/supabase/admin'
import { getEffectiveQuoteStatus, getTodayInIndia, quoteInputSchema } from '@/lib/admin/quotes'
import { calculateQuoteSnapshot } from '@/lib/admin/quote-calculations'
import type { Database } from '@/types/database'
import { z } from 'zod'

const statusSchema = z.enum(['all', 'draft', 'sent', 'accepted', 'rejected', 'expired'])
const enquiryIdSchema = z.string().uuid()

function validDate(value: string) {
  const date = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value
}

export async function GET(request: Request) {
  const access = await checkAdminAccess('staff')
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status })
  }

  const url = new URL(request.url)
  const search = (url.searchParams.get('q') ?? '').trim().toLocaleLowerCase('en-IN').slice(0, 120)
  const statusValue = url.searchParams.get('status') ?? 'all'
  const parsedStatus = statusSchema.safeParse(statusValue)
  if (!parsedStatus.success) {
    return NextResponse.json({ error: 'Invalid quote status filter.' }, { status: 400 })
  }
  const enquiryParam = url.searchParams.get('enquiry_id')
  const parsedEnquiryId = enquiryParam ? enquiryIdSchema.safeParse(enquiryParam) : null
  if (parsedEnquiryId && !parsedEnquiryId.success) {
    return NextResponse.json({ error: 'Invalid enquiry ID.' }, { status: 400 })
  }

  const supabaseAdmin = createAdminClient()
  const quoteRows: Database['public']['Tables']['quotes']['Row'][] = []
  for (let offset = 0; ; offset += 1000) {
    let query = supabaseAdmin
      .from('quotes')
      .select('*')
      .order('created_at', { ascending: false })
      .range(offset, offset + 999)
    if (parsedEnquiryId?.success) query = query.eq('enquiry_id', parsedEnquiryId.data)

    const { data, error } = await query
    if (error) {
      console.error('Admin quote list load failed:', error)
      return NextResponse.json({ error: 'Could not load quotes.' }, { status: 500 })
    }
    quoteRows.push(...(data ?? []))
    if (!data || data.length < 1000) break
  }

  const enquiryIds = [...new Set(quoteRows.map((quote) => quote.enquiry_id))]
  const today = getTodayInIndia()
  const expiredIds = quoteRows
    .filter((quote) => (quote.status === 'draft' || quote.status === 'sent') && quote.valid_until && quote.valid_until < today)
    .map((quote) => quote.id)
  for (let offset = 0; offset < expiredIds.length; offset += 500) {
    const batch = expiredIds.slice(offset, offset + 500)
    const { error: expirationError } = await supabaseAdmin
      .from('quotes')
      .update({ status: 'expired', updated_at: new Date().toISOString() })
      .in('id', batch)
      .in('status', ['draft', 'sent'])
    if (expirationError) {
      console.error('Quote expiration update failed:', expirationError)
      return NextResponse.json({ error: 'Could not update expired quote statuses.' }, { status: 500 })
    }
  }
  const expiredIdSet = new Set(expiredIds)
  for (const quote of quoteRows) {
    if (expiredIdSet.has(quote.id)) quote.status = 'expired'
  }

  const { data: enquiries, error: enquiriesError } = enquiryIds.length
    ? await supabaseAdmin
      .from('business_enquiries')
      .select('id, company_name, contact_person, email, phone')
      .in('id', enquiryIds)
    : { data: [], error: null }
  if (enquiriesError) {
    console.error('Quote enquiry details load failed:', enquiriesError)
    return NextResponse.json({ error: 'Could not load quote customer details.' }, { status: 500 })
  }

  const enquiryById = new Map((enquiries ?? []).map((enquiry) => [enquiry.id, enquiry]))
  const quotes = quoteRows.map((quote) => {
    const enquiry = enquiryById.get(quote.enquiry_id) ?? null
    const effectiveStatus = getEffectiveQuoteStatus(quote.status, quote.valid_until, today)
    return { ...quote, status: effectiveStatus, enquiry }
  }).filter((quote) => {
    const matchesStatus = parsedStatus.data === 'all' || quote.status === parsedStatus.data
    const matchesSearch = !search || [
      quote.quote_number,
      quote.enquiry?.company_name ?? '',
      quote.enquiry?.contact_person ?? '',
      quote.enquiry?.email ?? '',
      quote.enquiry?.phone ?? '',
    ].some((value) => value.toLocaleLowerCase('en-IN').includes(search))
    return matchesStatus && matchesSearch
  })

  return NextResponse.json({ quotes })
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
  const parsed = quoteInputSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid quote details.' }, { status: 400 })
  }
  if (!validDate(parsed.data.valid_until) || parsed.data.valid_until < getTodayInIndia()) {
    return NextResponse.json({ error: 'The validity date must be today or later.' }, { status: 400 })
  }

  const supabaseAdmin = createAdminClient()
  const [{ data: enquiry, error: enquiryError }, { data: settings, error: settingsError }] = await Promise.all([
    supabaseAdmin
      .from('business_enquiries')
      .select('id, company_name, contact_person, email, phone, business_type, quantity, location, buyer_gstin')
      .eq('id', parsed.data.enquiry_id)
      .maybeSingle(),
    supabaseAdmin.from('gst_settings').select('legal_business_name, trade_name, gstin, registered_address, phone, email').eq('id', true).maybeSingle(),
  ])
  if (enquiryError) {
    console.error('Enquiry load for quote failed:', enquiryError)
    return NextResponse.json({ error: 'Could not load this enquiry.' }, { status: 500 })
  }
  if (settingsError) {
    console.error('Seller details load for quote failed:', settingsError)
    return NextResponse.json({ error: 'Could not load seller details.' }, { status: 500 })
  }
  if (!enquiry) return NextResponse.json({ error: 'Enquiry not found.' }, { status: 404 })

  try {
    const calculation = calculateQuoteSnapshot(parsed.data, {
        legal_business_name: settings?.legal_business_name?.trim() || 'Butterfly FreshRide',
        trade_name: settings?.trade_name?.trim() || '',
        gstin: settings?.gstin?.trim() || '',
        registered_address: settings?.registered_address?.trim() || '',
        phone: settings?.phone?.trim() || '',
        email: settings?.email?.trim() || '',
      },
      {
        business_name: enquiry.company_name,
        contact_person: enquiry.contact_person,
        email: enquiry.email,
        phone: enquiry.phone,
        business_type: enquiry.business_type,
        quantity: enquiry.quantity,
        location: enquiry.location,
        gstin: enquiry.buyer_gstin ?? '',
      })

    const { data: created, error: createError } = await supabaseAdmin.rpc('create_b2b_quote', {
      p_enquiry_id: enquiry.id,
      p_created_by: access.userId,
      p_quote_data: calculation.quoteData,
      p_subtotal_paise: calculation.subtotalPaise,
      p_total_tax_paise: calculation.totalTaxPaise,
      p_total_paise: calculation.totalPaise,
      p_valid_until: parsed.data.valid_until,
    })
    if (createError) {
      if (createError.code === 'PGRST202') {
        return NextResponse.json({ error: 'Apply the B2B quote workflow migration before creating quotes.' }, { status: 503 })
      }
      console.error('B2B quote creation failed:', createError)
      return NextResponse.json({ error: 'Could not create this quote.' }, { status: 500 })
    }
    const quote = created?.[0]
    if (!quote) {
      console.error('B2B quote creation returned no quote record.')
      return NextResponse.json({ error: 'Could not confirm quote creation.' }, { status: 500 })
    }

    return NextResponse.json({ quote_id: quote.quote_id, quote_number: quote.quote_number }, { status: 201 })
  } catch (calculationError) {
    return NextResponse.json({
      error: calculationError instanceof Error ? calculationError.message : 'Could not calculate quote totals.',
    }, { status: 400 })
  }
}
