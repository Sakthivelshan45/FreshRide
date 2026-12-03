'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Plus, Save, Trash2 } from 'lucide-react'
import { calculateQuoteSnapshot } from '@/lib/admin/quote-calculations'
import { fetchAdminMutation } from '@/lib/admin/admin-toast'
import {
  formatQuoteMoney,
  getTodayInIndia,
  parseQuoteSnapshot,
  quoteInputSchema,
} from '@/lib/admin/quotes'
import type { Database } from '@/types/database'

type Enquiry = Pick<
  Database['public']['Tables']['business_enquiries']['Row'],
  'id' | 'company_name' | 'contact_person' | 'email' | 'phone' | 'business_type' | 'quantity' | 'location' | 'buyer_gstin'
>
type Quote = Database['public']['Tables']['quotes']['Row']
type QuoteFormLine = {
  description: string
  quantity: number | ''
  unit_price_rupees: string
  gst_rate_percent: number
}

function getRequestedQuantity(value: string): number | null {
  const matches = [...value.matchAll(/(?:^|[^\d])(\d{1,3}(?:,\d{3})+|\d+)(?=$|[^\d])/g)]
  if (matches.length !== 1) return null
  const quantity = Number(matches[0][1].replace(/,/g, ''))
  return Number.isSafeInteger(quantity) && quantity > 0 && quantity <= 100000 ? quantity : null
}

function getDefaultValidUntil() {
  const date = new Date()
  date.setDate(date.getDate() + 15)
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  return `${parts.find((part) => part.type === 'year')?.value}-${parts.find((part) => part.type === 'month')?.value}-${parts.find((part) => part.type === 'day')?.value}`
}

function amountInput(paise: number) {
  return (paise / 100).toFixed(2)
}

export default function QuoteForm({
  enquiry,
  quote,
  defaultTerms = '',
}: {
  enquiry: Enquiry
  quote?: Quote
  defaultTerms?: string
}) {
  const router = useRouter()
  const stored = quote ? parseQuoteSnapshot(quote.quote_data) : null
  const [lines, setLines] = useState<QuoteFormLine[]>(
    stored?.items.map((item) => ({
      description: item.description,
      quantity: item.quantity,
      unit_price_rupees: amountInput(item.unit_price_paise),
      gst_rate_percent: item.gst_rate_bps / 100,
    })) ?? [{
      description: '',
      quantity: getRequestedQuantity(enquiry.quantity) ?? '',
      unit_price_rupees: '',
      gst_rate_percent: 0,
    }]
  )
  const [discount, setDiscount] = useState(stored ? amountInput(stored.discount_paise) : '0.00')
  const [validUntil, setValidUntil] = useState(quote?.valid_until ?? getDefaultValidUntil())
  const [notes, setNotes] = useState(stored?.notes ?? '')
  const [terms, setTerms] = useState(stored?.terms ?? defaultTerms)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const input = {
    enquiry_id: enquiry.id,
    items: lines,
    discount_rupees: discount,
    valid_until: validUntil,
    notes,
    terms,
  }
  const preview = (() => {
    const parsed = quoteInputSchema.safeParse(input)
    if (!parsed.success) return null
    try {
      return calculateQuoteSnapshot(parsed.data, {}, {
        business_name: enquiry.company_name,
        contact_person: enquiry.contact_person,
        email: enquiry.email,
        phone: enquiry.phone,
        business_type: enquiry.business_type,
        quantity: enquiry.quantity,
        location: enquiry.location,
        gstin: enquiry.buyer_gstin ?? '',
      })
    } catch {
      return null
    }
  })()

  function updateLine(index: number, patch: Partial<QuoteFormLine>) {
    setLines((current) => current.map((line, lineIndex) => lineIndex === index ? { ...line, ...patch } : line))
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      const response = await fetchAdminMutation(quote ? `/api/admin/quotes/${quote.id}` : '/api/admin/quotes', {
        method: quote ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      }, {
        title: quote ? 'Quote updated' : 'Quote created',
        description: quote
          ? `Quote ${quote.quote_number} for ${enquiry.company_name} was updated.`
          : `A new quote was created for ${enquiry.company_name}.`,
      })
      const result = await response.json() as { quote_id?: string; quote_number?: string; error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not save this quote.')
      if (quote) {
        router.refresh()
      } else if (result.quote_id) {
        router.push(`/admin/quotes/${result.quote_id}`)
      } else {
        throw new Error('Quote saved, but the server did not return its ID.')
      }
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save this quote.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <section className="rounded-xl border border-[#E2E9E4] bg-white p-4 sm:p-5">
        <h2 className="text-sm font-semibold text-[#183628]">Customer details</h2>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <div><dt className="text-xs text-slate-500">Company</dt><dd className="mt-0.5 font-medium text-[#183628]">{enquiry.company_name}</dd></div>
          <div><dt className="text-xs text-slate-500">Contact</dt><dd className="mt-0.5 text-[#183628]">{enquiry.contact_person}</dd></div>
          <div><dt className="text-xs text-slate-500">Email</dt><dd className="mt-0.5 break-all text-[#183628]">{enquiry.email}</dd></div>
          <div><dt className="text-xs text-slate-500">Phone</dt><dd className="mt-0.5 text-[#183628]">{enquiry.phone}</dd></div>
          <div><dt className="text-xs text-slate-500">Buyer GSTIN</dt><dd className="mt-0.5 text-[#183628]">{enquiry.buyer_gstin || 'Not provided'}</dd></div>
          <div><dt className="text-xs text-slate-500">Location</dt><dd className="mt-0.5 text-[#183628]">{enquiry.location}</dd></div>
          <div><dt className="text-xs text-slate-500">Requested quantity</dt><dd className="mt-0.5 text-[#183628]">{enquiry.quantity}</dd></div>
        </dl>
      </section>

      <section className="overflow-hidden rounded-xl border border-[#E2E9E4] bg-white">
        <div className="flex items-center justify-between border-b border-[#E8EEE9] px-4 py-3 sm:px-5">
          <div>
            <h2 className="text-sm font-semibold text-[#183628]">Line items</h2>
            <p className="mt-0.5 text-xs text-slate-500">The first item’s quantity is prefilled from the enquiry when it contains one clear number. Prices are before GST.</p>
          </div>
          <button
            type="button"
            onClick={() => setLines((current) => [...current, { description: '', quantity: '', unit_price_rupees: '', gst_rate_percent: 0 }])}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#CBD7CE] px-3 text-sm font-medium text-[#1F4D3A] hover:bg-[#F3F7F4]"
          >
            <Plus aria-hidden="true" size={15} /> Add item
          </button>
        </div>
        <div className="space-y-3 p-4 sm:p-5">
          {lines.map((line, index) => (
            <fieldset key={index} className="grid gap-3 rounded-lg border border-[#E8EEE9] p-3 sm:grid-cols-[minmax(0,1.5fr)_minmax(5rem,.55fr)_minmax(7rem,.8fr)_minmax(6rem,.6fr)_auto] sm:items-end">
              <legend className="sr-only">Line item {index + 1}</legend>
              <label className="text-xs font-medium text-slate-600">
                Product / description
                <input
                  required
                  maxLength={200}
                  value={line.description}
                  onChange={(event) => updateLine(index, { description: event.target.value })}
                  className="mt-1 block min-h-10 w-full rounded-lg border border-[#DDE5DE] px-3 text-sm text-[#183628] outline-none focus:border-[#2F6B52] focus:ring-2 focus:ring-[#2F6B52]/15"
                  placeholder="Product or service"
                />
              </label>
              <label className="text-xs font-medium text-slate-600">
                Quantity
                <input
                  required
                  type="number"
                  min="1"
                  max="100000"
                  step="1"
                  value={line.quantity}
                  onChange={(event) => updateLine(index, {
                    quantity: event.target.value === '' ? '' : Number(event.target.value),
                  })}
                  className="mt-1 block min-h-10 w-full rounded-lg border border-[#DDE5DE] px-3 text-sm text-[#183628] outline-none focus:border-[#2F6B52] focus:ring-2 focus:ring-[#2F6B52]/15"
                />
                {index === 0 && (
                  <span className="mt-1 block font-normal text-slate-500">Enquiry requested: {enquiry.quantity}</span>
                )}
              </label>
              <label className="text-xs font-medium text-slate-600">
                Unit price (₹)
                <input
                  required
                  inputMode="decimal"
                  value={line.unit_price_rupees}
                  onChange={(event) => updateLine(index, { unit_price_rupees: event.target.value })}
                  className="mt-1 block min-h-10 w-full rounded-lg border border-[#DDE5DE] px-3 text-sm text-[#183628] outline-none focus:border-[#2F6B52] focus:ring-2 focus:ring-[#2F6B52]/15"
                  placeholder="0.00"
                />
              </label>
              <label className="text-xs font-medium text-slate-600">
                GST rate (%)
                <input
                  required
                  type="number"
                  min="0"
                  max="100"
                  step="1"
                  value={line.gst_rate_percent}
                  onChange={(event) => updateLine(index, { gst_rate_percent: Number(event.target.value) })}
                  className="mt-1 block min-h-10 w-full rounded-lg border border-[#DDE5DE] px-3 text-sm text-[#183628] outline-none focus:border-[#2F6B52] focus:ring-2 focus:ring-[#2F6B52]/15"
                />
              </label>
              <button
                type="button"
                disabled={lines.length === 1}
                onClick={() => setLines((current) => current.filter((_, lineIndex) => lineIndex !== index))}
                aria-label={`Remove line item ${index + 1}`}
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#E2E9E4] text-slate-500 hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Trash2 aria-hidden="true" size={16} />
              </button>
            </fieldset>
          ))}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-medium text-[#183628]">
              Discount (₹)
              <input
                inputMode="decimal"
                value={discount}
                onChange={(event) => setDiscount(event.target.value)}
                className="mt-1 block min-h-10 w-full rounded-lg border border-[#DDE5DE] px-3 text-sm outline-none focus:border-[#2F6B52] focus:ring-2 focus:ring-[#2F6B52]/15"
              />
            </label>
            <label className="text-sm font-medium text-[#183628]">
              Valid until
              <input
                required
                type="date"
                min={getTodayInIndia()}
                value={validUntil}
                onChange={(event) => setValidUntil(event.target.value)}
                className="mt-1 block min-h-10 w-full rounded-lg border border-[#DDE5DE] px-3 text-sm outline-none focus:border-[#2F6B52] focus:ring-2 focus:ring-[#2F6B52]/15"
              />
            </label>
          </div>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-4">
          <label className="block text-sm font-medium text-[#183628]">
            Notes
            <textarea value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={5000} rows={3} className="mt-1 block w-full rounded-lg border border-[#DDE5DE] px-3 py-2 text-sm outline-none focus:border-[#2F6B52] focus:ring-2 focus:ring-[#2F6B52]/15" />
          </label>
          <label className="block text-sm font-medium text-[#183628]">
            Terms and conditions
            <textarea value={terms} onChange={(event) => setTerms(event.target.value)} maxLength={5000} rows={4} className="mt-1 block w-full rounded-lg border border-[#DDE5DE] px-3 py-2 text-sm outline-none focus:border-[#2F6B52] focus:ring-2 focus:ring-[#2F6B52]/15" />
          </label>
        </div>

        <section aria-label="Quote totals" className="h-fit rounded-xl border border-[#DCE7DE] bg-[#F5F8F5] p-4">
          <h2 className="text-sm font-semibold text-[#183628]">Quote summary</h2>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between gap-3"><dt className="text-slate-600">Subtotal</dt><dd className="font-medium tabular-nums text-[#183628]">{preview ? formatQuoteMoney(preview.subtotalPaise) : '—'}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-slate-600">Discount</dt><dd className="font-medium tabular-nums text-[#183628]">{preview ? formatQuoteMoney(preview.discountPaise) : '—'}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-slate-600">GST</dt><dd className="font-medium tabular-nums text-[#183628]">{preview ? formatQuoteMoney(preview.totalTaxPaise) : '—'}</dd></div>
            <div className="flex justify-between gap-3 border-t border-[#DCE7DE] pt-3 text-base"><dt className="font-semibold text-[#183628]">Total</dt><dd className="font-bold tabular-nums text-[#1F4D3A]">{preview ? formatQuoteMoney(preview.totalPaise) : '—'}</dd></div>
          </dl>
          <p className="mt-3 text-xs text-slate-500">The server recalculates and validates all totals before saving.</p>
        </section>
      </div>

      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <div className="flex flex-wrap justify-end gap-3 border-t border-[#E2E9E4] pt-4">
        <button
          type="submit"
          disabled={saving || !preview}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#1F4D3A] px-5 text-sm font-semibold text-white hover:bg-[#183628] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Save aria-hidden="true" size={16} /> {saving ? 'Saving…' : quote ? 'Save draft changes' : 'Create quote'}
        </button>
      </div>
    </form>
  )
}
