'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Search } from 'lucide-react'
import { DataTable, EmptyState, Skeleton, StatusBadge } from '@/components/admin/AdminPrimitives'
import { formatQuoteDate, formatQuoteMoney } from '@/lib/admin/quotes'
import type { Database } from '@/types/database'

type QuoteRow = Database['public']['Tables']['quotes']['Row'] & {
  status: 'draft' | 'sent' | 'accepted' | 'rejected' | 'expired'
  enquiry: Pick<Database['public']['Tables']['business_enquiries']['Row'], 'id' | 'company_name' | 'contact_person' | 'email' | 'phone'> | null
}
type QuoteStatusFilter = 'all' | QuoteRow['status']

const filters: { value: QuoteStatusFilter; label: string }[] = [
  { value: 'all', label: 'All statuses' },
  { value: 'draft', label: 'Draft' },
  { value: 'sent', label: 'Sent' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'expired', label: 'Expired' },
]

function isQuoteStatus(value: string): value is QuoteStatusFilter {
  return filters.some((filter) => filter.value === value)
}

export default function QuotesList({
  initialSearch,
  initialStatus,
  enquiryId,
}: {
  initialSearch: string
  initialStatus: string
  enquiryId: string
}) {
  const [query, setQuery] = useState(initialSearch)
  const [status, setStatus] = useState<QuoteStatusFilter>(isQuoteStatus(initialStatus) ? initialStatus : 'all')
  const [quotes, setQuotes] = useState<QuoteRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    const timeout = window.setTimeout(async () => {
      setLoading(true)
      setError('')
      const params = new URLSearchParams()
      if (query.trim()) params.set('q', query.trim())
      if (status !== 'all') params.set('status', status)
      if (enquiryId) params.set('enquiry_id', enquiryId)
      try {
        const response = await fetch(`/api/admin/quotes?${params}`, {
          cache: 'no-store',
          signal: controller.signal,
        })
        const result = await response.json() as { quotes?: QuoteRow[]; error?: string }
        if (!response.ok || !result.quotes) throw new Error(result.error || 'Could not load quotes.')
        setQuotes(result.quotes)
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setError(loadError instanceof Error ? loadError.message : 'Could not load quotes.')
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }, 180)

    return () => {
      window.clearTimeout(timeout)
      controller.abort()
    }
  }, [enquiryId, query, status])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (query.trim()) params.set('q', query.trim())
    else params.delete('q')
    if (status !== 'all') params.set('status', status)
    else params.delete('status')
    const url = `${window.location.pathname}${params.size ? `?${params}` : ''}${window.location.hash}`
    window.history.replaceState(null, '', url)
  }, [query, status])

  function clearFilters() {
    setQuery('')
    setStatus('all')
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_13rem]">
        <label className="min-w-0 text-sm font-medium text-[#183628]">
          Search quotes
          <span className="relative mt-1.5 block">
            <Search aria-hidden="true" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="min-h-11 w-full rounded-lg border border-[#DDE5DE] bg-white pl-9 pr-3 text-sm outline-none focus:border-[#2F6B52] focus:ring-2 focus:ring-[#2F6B52]/15"
              placeholder="Quote number, company, phone or email"
            />
          </span>
        </label>
        <label className="text-sm font-medium text-[#183628]">
          Status
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value as QuoteStatusFilter)}
            className="mt-1.5 block min-h-11 w-full rounded-lg border border-[#DDE5DE] bg-white px-3 text-sm outline-none focus:border-[#2F6B52] focus:ring-2 focus:ring-[#2F6B52]/15"
          >
            {filters.map((filter) => <option key={filter.value} value={filter.value}>{filter.label}</option>)}
          </select>
        </label>
      </div>

      {enquiryId && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-[#DCE7DE] bg-[#F5F8F5] p-3 text-sm">
          <span className="text-[#183628]">Showing quotes for this enquiry.</span>
          <Link href="/admin/quotes" className="font-medium text-[#1F4D3A] underline-offset-2 hover:underline">View all quotes</Link>
        </div>
      )}
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {loading ? (
        <div className="space-y-3 rounded-xl border border-[#E2E9E4] bg-white p-4" aria-label="Loading quotes">
          {Array.from({ length: 5 }, (_, index) => <Skeleton key={index} className="h-10 w-full" />)}
        </div>
      ) : quotes.length === 0 ? (
        <EmptyState
          title={query || status !== 'all' ? 'No quotes match these filters' : 'No quotes yet'}
          description={query || status !== 'all' ? 'Try another search or clear the current filters.' : 'Create a quote from a B2B enquiry to start the quote workflow.'}
          action={(query || status !== 'all') ? (
            <button type="button" onClick={clearFilters} className="rounded-lg border border-[#CBD7CE] px-4 py-2 text-sm font-medium text-[#1F4D3A] hover:bg-[#F3F7F4]">Clear filters</button>
          ) : undefined}
        />
      ) : (
        <DataTable
          caption="B2B quotes"
          headers={['Quote number', 'Customer', 'Created', 'Valid until', 'Total', 'Status']}
        >
          {quotes.map((quote) => (
            <tr key={quote.id} className="text-[#183628]">
              <td className="whitespace-nowrap px-4 py-3 font-medium">
                <Link href={`/admin/quotes/${quote.id}`} className="text-[#1F4D3A] underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52]">
                  {quote.quote_number}
                </Link>
              </td>
              <td className="max-w-56 px-4 py-3">
                <span className="block truncate font-medium">{quote.enquiry?.company_name ?? 'Enquiry unavailable'}</span>
                <span className="block truncate text-xs text-slate-500">{quote.enquiry?.contact_person ?? ''}</span>
              </td>
              <td className="whitespace-nowrap px-4 py-3">{formatQuoteDate(quote.created_at)}</td>
              <td className="whitespace-nowrap px-4 py-3">{formatQuoteDate(quote.valid_until)}</td>
              <td className="whitespace-nowrap px-4 py-3 font-semibold">{formatQuoteMoney(quote.total_paise)}</td>
              <td className="px-4 py-3"><StatusBadge status={quote.status} /></td>
            </tr>
          ))}
        </DataTable>
      )}
    </div>
  )
}
