import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import QuoteForm from '@/components/admin/QuoteForm'
import { checkAdminAccess } from '@/lib/admin/authorization'
import { createAdminClient } from '@/lib/supabase/admin'

export const metadata: Metadata = { title: 'Create Quote | Admin' }

export default async function NewQuotePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const access = await checkAdminAccess('staff')
  if (!access.authorized) {
    if (access.status === 500) throw new Error(access.message)
    redirect(access.status === 401 ? '/account/login' : '/admin')
  }
  const params = await searchParams
  const enquiryId = typeof params.enquiry_id === 'string' ? params.enquiry_id : ''
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(enquiryId)) {
    redirect('/admin/enquiries')
  }

  const supabaseAdmin = createAdminClient()
  const [{ data: enquiry, error }, { data: settings, error: settingsError }] = await Promise.all([
    supabaseAdmin
      .from('business_enquiries')
      .select('id, company_name, contact_person, email, phone, business_type, quantity, location, buyer_gstin')
      .eq('id', enquiryId)
      .maybeSingle(),
    supabaseAdmin.from('gst_settings').select('terms').eq('id', true).maybeSingle(),
  ])
  if (error) {
    console.error('Enquiry load for quote form failed:', error)
    throw new Error('Could not load this enquiry.')
  }
  if (settingsError) {
    console.error('Seller terms load for quote form failed:', settingsError)
    throw new Error('Could not load quote terms.')
  }
  if (!enquiry) redirect('/admin/enquiries')

  return (
    <div className="mx-auto max-w-[1100px] space-y-5 p-4 sm:p-6 lg:p-8">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/admin/enquiries" className="text-sm font-medium text-[#1F4D3A] hover:underline">← B2B enquiries</Link>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#183628] sm:text-3xl">Create quote</h1>
          <p className="mt-1 text-sm text-slate-600">Create a draft quote for {enquiry.company_name}. The enquiry becomes Quoted after the quote is saved.</p>
        </div>
        <Link href={`/admin/quotes?enquiry_id=${encodeURIComponent(enquiry.id)}`} className="inline-flex min-h-10 items-center rounded-lg border border-[#CBD7CE] px-3 text-sm font-medium text-[#1F4D3A] hover:bg-[#F3F7F4]">View existing quotes</Link>
      </header>
      <QuoteForm enquiry={enquiry} defaultTerms={settings?.terms ?? ''} />
    </div>
  )
}
