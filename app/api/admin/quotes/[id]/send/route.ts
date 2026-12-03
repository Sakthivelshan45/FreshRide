import { NextResponse } from 'next/server'
import { Resend } from 'resend'
import { z } from 'zod'
import { checkAdminAccess } from '@/lib/admin/authorization'
import { createAdminClient } from '@/lib/supabase/admin'
import { createQuotePdf, quoteFileName } from '@/lib/admin/quote-pdf'
import { getEffectiveQuoteStatus, parseQuoteSnapshot } from '@/lib/admin/quotes'

export const runtime = 'nodejs'

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character] ?? character)
}

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = await checkAdminAccess('staff')
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status })
  }
  const { id } = await params
  const parsedId = z.string().uuid().safeParse(id)
  if (!parsedId.success) return NextResponse.json({ error: 'Invalid quote ID.' }, { status: 400 })

  const apiKey = process.env.RESEND_API_KEY
  const from = process.env.RESEND_FROM_EMAIL
  if (!apiKey || !from) {
    return NextResponse.json({
      error: 'Quote email is not configured. Set RESEND_API_KEY and RESEND_FROM_EMAIL, with the sender domain verified in Resend.',
    }, { status: 503 })
  }

  const supabaseAdmin = createAdminClient()
  const { data: quote, error: quoteError } = await supabaseAdmin
    .from('quotes')
    .select('*')
    .eq('id', parsedId.data)
    .maybeSingle()
  if (quoteError) {
    console.error('Quote email load failed:', quoteError)
    return NextResponse.json({ error: 'Could not load this quote.' }, { status: 500 })
  }
  if (!quote) return NextResponse.json({ error: 'Quote not found.' }, { status: 404 })
  if (getEffectiveQuoteStatus(quote.status, quote.valid_until) === 'expired') {
    return NextResponse.json({ error: 'Expired quotes cannot be sent.' }, { status: 409 })
  }
  if (quote.status !== 'draft') {
    return NextResponse.json({ error: 'Only draft quotes can be sent.' }, { status: 409 })
  }

  const snapshot = parseQuoteSnapshot(quote.quote_data)
  if (!snapshot) {
    console.error('Quote contains malformed stored quote data:', quote.id)
    return NextResponse.json({ error: 'Stored quote data is invalid and cannot be emailed.' }, { status: 409 })
  }
  const recipient = snapshot.buyer_snapshot.email?.trim()
  if (!recipient) return NextResponse.json({ error: 'The enquiry has no customer email address.' }, { status: 409 })

  let pdf: ArrayBuffer
  try {
    pdf = createQuotePdf({ ...quote, status: 'sent' })
  } catch (pdfError) {
    console.error('Quote email PDF generation failed:', pdfError)
    return NextResponse.json({ error: 'Could not prepare the quote PDF.' }, { status: 500 })
  }

  const buyerName = snapshot.buyer_snapshot.contact_person || snapshot.buyer_snapshot.business_name || 'Customer'
  const resend = new Resend(apiKey)
  const { error: sendError } = await resend.emails.send({
    from,
    to: recipient,
    subject: `Quotation ${quote.quote_number} from Butterfly FreshRide`,
    html: `<p>Hello ${escapeHtml(buyerName)},</p><p>Please find quotation <strong>${escapeHtml(quote.quote_number)}</strong> attached. It is valid until ${escapeHtml(quote.valid_until ?? 'further notice')}.</p><p>Regards,<br>${escapeHtml(snapshot.seller_snapshot.legal_business_name || 'Butterfly FreshRide')}</p>`,
    attachments: [{
      filename: quoteFileName(quote),
      content: Buffer.from(pdf),
    }],
  })
  if (sendError) {
    console.error('Quote email delivery failed:', sendError)
    return NextResponse.json({ error: 'Could not send this quote email. Check the email provider configuration and server logs.' }, { status: 502 })
  }

  const { data: updated, error: updateError } = await supabaseAdmin
    .from('quotes')
    .update({ status: 'sent', updated_at: new Date().toISOString() })
    .eq('id', quote.id)
    .eq('status', 'draft')
    .select('*')
    .maybeSingle()
  if (updateError || !updated) {
    if (updateError) console.error('Quote status update after email failed:', updateError)
    return NextResponse.json({
      error: 'The email was sent, but the quote status could not be updated. Reload the quote before retrying.',
    }, { status: 500 })
  }

  const { error: activityError } = await supabaseAdmin.from('admin_activity_log').insert({
    actor_id: access.userId,
    action: 'sent',
    entity_type: 'quote',
    entity_id: quote.id,
    details: { quote_number: quote.quote_number, recipient },
  })
  if (activityError) {
    console.error('Quote sent activity log insert failed:', activityError)
    return NextResponse.json({ error: 'The email was sent and quote marked sent, but its activity could not be recorded.' }, { status: 500 })
  }

  return NextResponse.json({ quote: updated })
}
