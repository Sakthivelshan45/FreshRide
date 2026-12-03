import { NextResponse } from 'next/server'
import { z } from 'zod'
import { calculateQuoteSnapshot } from '@/lib/admin/quote-calculations'
import { getEffectiveQuoteStatus, getTodayInIndia, parseQuoteSnapshot, quoteInputSchema } from '@/lib/admin/quotes'
import { checkAdminAccess } from '@/lib/admin/authorization'
import { createAdminClient } from '@/lib/supabase/admin'

const idSchema = z.string().uuid()
const statusSchema = z.object({ status: z.enum(['accepted', 'rejected']) }).strict()

function validDate(value: string) {
  const date = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value
}

async function loadQuote(id: string) {
  const supabaseAdmin = createAdminClient()
  const { data: quote, error } = await supabaseAdmin
    .from('quotes')
    .select('*')
    .eq('id', id)
    .maybeSingle()
  if (error) {
    console.error('Admin quote load failed:', error)
    return { error: NextResponse.json({ error: 'Could not load this quote.' }, { status: 500 }) }
  }
  if (!quote) return { error: NextResponse.json({ error: 'Quote not found.' }, { status: 404 }) }

  const { data: enquiry, error: enquiryError } = await supabaseAdmin
    .from('business_enquiries')
    .select('*')
    .eq('id', quote.enquiry_id)
    .maybeSingle()
  if (enquiryError) {
    console.error('Quote enquiry load failed:', enquiryError)
    return { error: NextResponse.json({ error: 'Could not load this quote’s enquiry.' }, { status: 500 }) }
  }
  if (!enquiry) return { error: NextResponse.json({ error: 'The enquiry for this quote no longer exists.' }, { status: 404 }) }
  let currentQuote = quote
  if ((quote.status === 'draft' || quote.status === 'sent') && quote.valid_until && quote.valid_until < getTodayInIndia()) {
    const updatedAt = new Date().toISOString()
    const { error: expirationError } = await supabaseAdmin
      .from('quotes')
      .update({ status: 'expired', updated_at: updatedAt })
      .eq('id', quote.id)
      .in('status', ['draft', 'sent'])
    if (expirationError) {
      console.error('Quote expiration update failed:', expirationError)
      return { error: NextResponse.json({ error: 'Could not update this quote’s expired status.' }, { status: 500 }) }
    }
    currentQuote = { ...quote, status: 'expired', updated_at: updatedAt }
  }
  return { quote: { ...currentQuote, status: getEffectiveQuoteStatus(currentQuote.status, currentQuote.valid_until) }, enquiry, supabaseAdmin }
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = await checkAdminAccess('staff')
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status })
  }
  const { id } = await params
  const parsedId = idSchema.safeParse(id)
  if (!parsedId.success) return NextResponse.json({ error: 'Invalid quote ID.' }, { status: 400 })

  const result = await loadQuote(parsedId.data)
  if ('error' in result) return result.error
  return NextResponse.json({ quote: result.quote, enquiry: result.enquiry })
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = await checkAdminAccess('staff')
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status })
  }
  const { id } = await params
  const parsedId = idSchema.safeParse(id)
  if (!parsedId.success) return NextResponse.json({ error: 'Invalid quote ID.' }, { status: 400 })

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 })
  }

  const result = await loadQuote(parsedId.data)
  if ('error' in result) return result.error
  const { quote, enquiry, supabaseAdmin } = result
  if (quote.status === 'expired') {
    return NextResponse.json({ error: 'Expired quotes cannot be changed.' }, { status: 409 })
  }

  const statusUpdate = statusSchema.safeParse(body)
  if (statusUpdate.success) {
    if (!['draft', 'sent'].includes(quote.status)) {
      return NextResponse.json({ error: 'Only draft or sent quotes can be marked accepted or rejected.' }, { status: 409 })
    }
    const { data: updated, error } = await supabaseAdmin
      .from('quotes')
      .update({ status: statusUpdate.data.status, updated_at: new Date().toISOString() })
      .eq('id', quote.id)
      .in('status', ['draft', 'sent'])
      .select('*')
      .maybeSingle()
    if (error) {
      console.error('Quote status update failed:', error)
      return NextResponse.json({ error: 'Could not update quote status.' }, { status: 500 })
    }
    if (!updated) return NextResponse.json({ error: 'Quote status changed; reload and try again.' }, { status: 409 })

    const { error: activityError } = await supabaseAdmin.from('admin_activity_log').insert({
      actor_id: access.userId,
      action: statusUpdate.data.status,
      entity_type: 'quote',
      entity_id: quote.id,
      details: { quote_number: quote.quote_number },
    })
    if (activityError) {
      console.error('Quote status activity log insert failed:', activityError)
      return NextResponse.json({ error: 'Quote status changed, but its activity could not be recorded.' }, { status: 500 })
    }
    return NextResponse.json({ quote: updated })
  }

  if (quote.status !== 'draft') {
    return NextResponse.json({ error: 'Only draft quotes can be edited.' }, { status: 409 })
  }
  const parsed = quoteInputSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid quote details.' }, { status: 400 })
  }
  if (parsed.data.enquiry_id !== quote.enquiry_id) {
    return NextResponse.json({ error: 'A quote cannot be moved to another enquiry.' }, { status: 400 })
  }
  if (!validDate(parsed.data.valid_until) || parsed.data.valid_until < getTodayInIndia()) {
    return NextResponse.json({ error: 'The validity date must be today or later.' }, { status: 400 })
  }
  const previousSnapshot = parseQuoteSnapshot(quote.quote_data)
  if (!previousSnapshot) {
    console.error('Quote contains malformed stored quote data:', quote.id)
    return NextResponse.json({ error: 'Stored quote data is invalid and cannot be edited.' }, { status: 409 })
  }

  try {
    const calculation = calculateQuoteSnapshot(
      parsed.data,
      previousSnapshot.seller_snapshot,
      {
        business_name: enquiry.company_name,
        contact_person: enquiry.contact_person,
        email: enquiry.email,
        phone: enquiry.phone,
        business_type: enquiry.business_type,
        quantity: enquiry.quantity,
        location: enquiry.location,
        gstin: enquiry.buyer_gstin ?? '',
      }
    )
    const { data: updated, error } = await supabaseAdmin
      .from('quotes')
      .update({
        quote_data: calculation.quoteData,
        subtotal_paise: calculation.subtotalPaise,
        total_tax_paise: calculation.totalTaxPaise,
        total_paise: calculation.totalPaise,
        valid_until: parsed.data.valid_until,
        updated_at: new Date().toISOString(),
      })
      .eq('id', quote.id)
      .eq('status', 'draft')
      .select('*')
      .maybeSingle()
    if (error) {
      console.error('Draft quote update failed:', error)
      return NextResponse.json({ error: 'Could not save quote changes.' }, { status: 500 })
    }
    if (!updated) return NextResponse.json({ error: 'Quote is no longer a draft. Reload before editing.' }, { status: 409 })

    const { error: activityError } = await supabaseAdmin.from('admin_activity_log').insert({
      actor_id: access.userId,
      action: 'updated',
      entity_type: 'quote',
      entity_id: quote.id,
      details: { quote_number: quote.quote_number },
    })
    if (activityError) {
      console.error('Draft quote activity log insert failed:', activityError)
      return NextResponse.json({ error: 'Quote was updated, but its activity could not be recorded.' }, { status: 500 })
    }
    return NextResponse.json({ quote: updated })
  } catch (calculationError) {
    return NextResponse.json({
      error: calculationError instanceof Error ? calculationError.message : 'Could not calculate quote totals.',
    }, { status: 400 })
  }
}
