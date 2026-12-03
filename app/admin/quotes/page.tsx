import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import QuotesList from '@/components/admin/QuotesList'
import { checkAdminAccess } from '@/lib/admin/authorization'

export const metadata: Metadata = { title: 'B2B Quotes | Admin' }

export default async function AdminQuotesPage({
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
  const stringParam = (value: string | string[] | undefined) => typeof value === 'string' ? value : ''

  return (
    <div className="mx-auto max-w-[1480px] space-y-5 p-4 sm:p-6 lg:p-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-[#183628] sm:text-3xl">B2B Quotes</h1>
        <p className="mt-1 text-sm text-slate-600">Search, review, email and manage quotations created from business enquiries.</p>
      </header>
      <QuotesList
        initialSearch={stringParam(params.q)}
        initialStatus={stringParam(params.status)}
        enquiryId={stringParam(params.enquiry_id)}
      />
    </div>
  )
}
