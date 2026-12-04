'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Download, Mail, Printer } from 'lucide-react'
import QuoteForm from '@/components/admin/QuoteForm'
import { StatusBadge } from '@/components/admin/AdminPrimitives'
import { formatQuoteDate, formatQuoteMoney, parseQuoteSnapshot } from '@/lib/admin/quotes'
import { fetchAdminMutation } from '@/lib/admin/admin-toast'
import type { Database } from '@/types/database'

type Quote = Omit<Database['public']['Tables']['quotes']['Row'], 'status'> & {
  status: 'draft' | 'sent' | 'accepted' | 'rejected' | 'expired'
}
type Enquiry = Database['public']['Tables']['business_enquiries']['Row']

export default function QuoteDetailView({
  quote,
  enquiry,
  defaultTerms,
}: {
  quote: Quote
  enquiry: Enquiry
  defaultTerms: string
}) {
  const router = useRouter()
  const [status, setStatus] = useState(quote.status)
  const [busyAction, setBusyAction] = useState<'send' | 'accepted' | 'rejected' | null>(null)
  const [error, setError] = useState('')
  const snapshot = parseQuoteSnapshot(quote.quote_data)

  async function updateStatus(nextStatus: 'accepted' | 'rejected') {
    setBusyAction(nextStatus)
    setError('')
    try {
      const response = await fetchAdminMutation(`/api/admin/quotes/${quote.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      }, {
        title: `Quote marked as ${nextStatus}`,
        description: `Quote ${quote.quote_number} for ${enquiry.company_name} is now ${nextStatus}.`,
      })
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not update quote status.')
      setStatus(nextStatus)
      router.refresh()
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Could not update quote status.')
    } finally {
      setBusyAction(null)
    }
  }

  async function sendQuote() {
    setBusyAction('send')
    setError('')
    try {
      const response = await fetchAdminMutation(`/api/admin/quotes/${quote.id}/send`, { method: 'POST' }, {
        title: 'Quote sent',
        description: `Quote ${quote.quote_number} was emailed to ${enquiry.company_name}.`,
      })
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not send this quote.')
      setStatus('sent')
      router.refresh()
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Could not send this quote.')
    } finally {
      setBusyAction(null)
    }
  }

  if (!snapshot) {
    return <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">Stored quote data is invalid and cannot be displayed.</p>
  }

  return (
    <div className="space-y-5">
      <style jsx global>{`
        @media print {
          body * { visibility: hidden !important; }
          .quote-print-root, .quote-print-root * { visibility: visible !important; }
          .quote-print-root { position: absolute; inset: 0; width: 100%; padding: 24px; }
        }
      `}</style>
      <header className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/admin/quotes" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#CBD7CE] px-3 text-sm font-medium text-[#1F4D3A] hover:bg-[#F3F7F4]">
          <ArrowLeft aria-hidden="true" size={16} /> Quotes
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <a href={`/api/admin/quotes/${quote.id}/pdf`} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#CBD7CE] px-3 text-sm font-medium text-[#1F4D3A] hover:bg-[#F3F7F4]">
            <Download aria-hidden="true" size={16} /> Download PDF
          </a>
          <button type="button" onClick={() => window.print()} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#CBD7CE] px-3 text-sm font-medium text-[#1F4D3A] hover:bg-[#F3F7F4]">
            <Printer aria-hidden="true" size={16} /> Print
          </button>
          {status === 'draft' && (
            <button type="button" onClick={() => void sendQuote()} disabled={busyAction !== null} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#1F4D3A] px-4 text-sm font-semibold text-white hover:bg-[#183628] disabled:opacity-50">
              <Mail aria-hidden="true" size={16} /> {busyAction === 'send' ? 'Sending…' : 'Send quote'}
            </button>
          )}
          {(status === 'draft' || status === 'sent') && (
            <>
              <button type="button" onClick={() => void updateStatus('accepted')} disabled={busyAction !== null} className="min-h-10 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-sm font-medium text-emerald-800 hover:bg-emerald-100 disabled:opacity-50">
                {busyAction === 'accepted' ? 'Updating…' : 'Mark accepted'}
              </button>
              <button type="button" onClick={() => void updateStatus('rejected')} disabled={busyAction !== null} className="min-h-10 rounded-lg border border-red-200 bg-red-50 px-3 text-sm font-medium text-red-800 hover:bg-red-100 disabled:opacity-50">
                {busyAction === 'rejected' ? 'Updating…' : 'Mark rejected'}
              </button>
            </>
          )}
        </div>
      </header>

      {error && <p role="alert" className="print:hidden rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      <article className="quote-print-root rounded-xl border border-[#E2E9E4] bg-white p-5 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-5 border-b-2 border-[#1F4D3A] pb-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#1F4D3A]">Butterfly FreshRide</p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#183628] sm:text-3xl">Quotation</h1>
            <p className="mt-2 text-sm text-slate-600">{snapshot.seller_snapshot.legal_business_name || 'Butterfly FreshRide'}</p>
            {snapshot.seller_snapshot.registered_address && <p className="mt-1 max-w-lg text-sm text-slate-600">{snapshot.seller_snapshot.registered_address}</p>}
            {snapshot.seller_snapshot.gstin && <p className="mt-1 text-sm text-slate-600">GSTIN: {snapshot.seller_snapshot.gstin}</p>}
          </div>
          <div className="min-w-52 rounded-lg bg-[#F3F7F4] p-4 text-sm">
            <div className="flex items-center justify-between gap-4"><span className="text-slate-500">Quote no.</span><strong className="text-[#183628]">{quote.quote_number}</strong></div>
            <div className="mt-2 flex items-center justify-between gap-4"><span className="text-slate-500">Created</span><span>{formatQuoteDate(quote.created_at)}</span></div>
            <div className="mt-2 flex items-center justify-between gap-4"><span className="text-slate-500">Valid until</span><span>{formatQuoteDate(quote.valid_until)}</span></div>
            <div className="mt-3 flex items-center justify-between gap-4"><span className="text-slate-500">Status</span><StatusBadge status={status} /></div>
          </div>
        </div>

        <section className="mt-6 rounded-lg border border-[#E8EEE9] p-4">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-[#1F4D3A]">Prepared for</h2>
          <p className="mt-2 font-semibold text-[#183628]">{snapshot.buyer_snapshot.business_name || enquiry.company_name}</p>
          <p className="mt-1 text-sm text-slate-600">{snapshot.buyer_snapshot.contact_person || enquiry.contact_person}</p>
          <p className="mt-1 break-all text-sm text-slate-600">{snapshot.buyer_snapshot.email || enquiry.email}</p>
          <p className="mt-1 text-sm text-slate-600">
            {[snapshot.buyer_snapshot.phone, snapshot.buyer_snapshot.location].filter(Boolean).join(' · ')}
          </p>
          {snapshot.buyer_snapshot.gstin && <p className="mt-1 text-sm text-slate-600">GSTIN: {snapshot.buyer_snapshot.gstin}</p>}
        </section>

        <div className="mt-6 overflow-x-auto">
          <p className="mb-2 text-xs text-slate-500">{snapshot.items.length} {snapshot.items.length === 1 ? 'line item' : 'line items'}</p>
          <table className="w-full min-w-[620px] border-collapse text-left text-sm">
            <thead className="bg-[#1F4D3A] text-white">
              <tr>
                <th scope="col" className="px-3 py-3">#</th>
                <th scope="col" className="rounded-l-lg px-3 py-3">Product / service</th>
                <th scope="col" className="px-3 py-3 text-right">Qty</th>
                <th scope="col" className="px-3 py-3 text-right">Unit price</th>
                <th scope="col" className="px-3 py-3 text-right">GST</th>
                <th scope="col" className="px-3 py-3 text-right">Tax</th>
                <th scope="col" className="rounded-r-lg px-3 py-3 text-right">Line total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8EEE9]">
              {snapshot.items.map((item, index) => (
                <tr key={`${item.description}-${index}`} className="text-[#183628]">
                  <td className="px-3 py-3 tabular-nums text-slate-500">{index + 1}</td>
                  <td className="px-3 py-3 font-medium">{item.description}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">{item.quantity.toLocaleString('en-IN')}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">{formatQuoteMoney(item.unit_price_paise)}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">{item.gst_rate_bps / 100}%</td>
                  <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">{formatQuoteMoney(item.tax_paise)}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums">{formatQuoteMoney(item.total_paise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-5 flex justify-end">
          <dl className="w-full max-w-sm space-y-2 text-sm">
            <div className="flex justify-between gap-4"><dt className="text-slate-600">Subtotal</dt><dd className="font-medium tabular-nums">{formatQuoteMoney(snapshot.subtotal_paise)}</dd></div>
            {snapshot.discount_paise > 0 && <div className="flex justify-between gap-4"><dt className="text-slate-600">Discount</dt><dd className="font-medium tabular-nums">−{formatQuoteMoney(snapshot.discount_paise)}</dd></div>}
            <div className="flex justify-between gap-4"><dt className="text-slate-600">Taxable amount</dt><dd className="font-medium tabular-nums">{formatQuoteMoney(snapshot.taxable_value_paise)}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-slate-600">GST</dt><dd className="font-medium tabular-nums">{formatQuoteMoney(snapshot.total_tax_paise)}</dd></div>
            <div className="flex justify-between gap-4 border-t border-[#DDE5DE] pt-3 text-base"><dt className="font-bold text-[#183628]">Total</dt><dd className="font-bold tabular-nums text-[#1F4D3A]">{formatQuoteMoney(snapshot.total_paise)}</dd></div>
          </dl>
        </div>

        {snapshot.notes && <section className="mt-7 border-t border-[#E8EEE9] pt-4"><h2 className="text-xs font-semibold uppercase tracking-wide text-[#1F4D3A]">Notes</h2><p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{snapshot.notes}</p></section>}
        {snapshot.terms && <section className="mt-5 border-t border-[#E8EEE9] pt-4"><h2 className="text-xs font-semibold uppercase tracking-wide text-[#1F4D3A]">Terms and conditions</h2><p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{snapshot.terms}</p></section>}
        <p className="mt-8 border-t border-[#E8EEE9] pt-4 text-xs text-slate-500">This quotation is valid until {formatQuoteDate(quote.valid_until)}.</p>
      </article>

      {status === 'draft' && (
        <section className="space-y-4 print:hidden">
          <div>
            <h2 className="text-lg font-semibold text-[#183628]">Edit draft quote</h2>
            <p className="mt-1 text-sm text-slate-600">Only draft quotes can be edited. Sent quotes retain their original terms.</p>
          </div>
          <QuoteForm enquiry={enquiry} quote={quote} defaultTerms={defaultTerms} />
        </section>
      )}
    </div>
  )
}
