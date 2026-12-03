import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import QuoteDetailView from '@/components/admin/QuoteDetailView'
import { getEffectiveQuoteStatus, getTodayInIndia } from '@/lib/admin/quotes'
import { checkAdminAccess } from '@/lib/admin/authorization'
import { createAdminClient } from '@/lib/supabase/admin'

export const metadata: Metadata = { title: 'Quote | Admin' }

export default async function QuoteDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const access = await checkAdminAccess('staff')
  if (!access.authorized) {
    if (access.status === 500) throw new Error(access.message)
    redirect(access.status === 401 ? '/account/login' : '/admin')
  }
  const { id } = await params
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) notFound()

  const supabaseAdmin = createAdminClient()
  const { data: quote, error } = await supabaseAdmin
    .from('quotes')
    .select('*')
    .eq('id', id)
    .maybeSingle()
  if (error) {
    console.error('Admin quote details load failed:', error)
    throw new Error('Could not load this quote.')
  }
  if (!quote) notFound()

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
      throw new Error('Could not update this quote’s expired status.')
    }
    currentQuote = { ...quote, status: 'expired', updated_at: updatedAt }
  }

  const [{ data: enquiry, error: enquiryError }, { data: settings, error: settingsError }] = await Promise.all([
    supabaseAdmin
      .from('business_enquiries')
      .select('*')
      .eq('id', currentQuote.enquiry_id)
      .maybeSingle(),
    supabaseAdmin.from('gst_settings').select('terms').eq('id', true).maybeSingle(),
  ])
  if (enquiryError) {
    console.error('Quote enquiry details load failed:', enquiryError)
    throw new Error('Could not load the enquiry for this quote.')
  }
  if (settingsError) {
    console.error('Quote seller terms load failed:', settingsError)
    throw new Error('Could not load quote terms.')
  }
  if (!enquiry) notFound()

  return (
    <div className="mx-auto max-w-[1100px] space-y-5 p-4 sm:p-6 lg:p-8">
      <QuoteDetailView
        quote={{ ...currentQuote, status: getEffectiveQuoteStatus(currentQuote.status, currentQuote.valid_until) }}
        enquiry={enquiry}
        defaultTerms={settings?.terms ?? ''}
      />
    </div>
  )
}
