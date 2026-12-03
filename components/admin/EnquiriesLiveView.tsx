'use client'

import { useCallback, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Building2,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Copy,
  Mail,
  MessageCircle,
  MessageSquare,
  Phone,
  Save,
  Search,
  MapPin,
  Package,
  UserRound,
} from 'lucide-react'
import type { Database } from '@/types/database'
import { createClient } from '@/lib/supabase/client'
import { useAdminRealtimeToast } from '@/components/admin/useAdminRealtimeToast'
import { fetchAdminMutation } from '@/lib/admin/admin-toast'
import { useRealtimeTable, type AdminRealtimeChange, type AdminRealtimeListener } from '@/lib/hooks/useRealtimeTable'
import { useInitialRows } from '@/lib/hooks/useInitialRows'

type BusinessEnquiry = Database['public']['Tables']['business_enquiries']['Row']
type StatusFilter = 'all' | 'new' | 'contacted' | 'quoted' | 'won' | 'lost'
type EnquirySort = 'newest' | 'quantity' | 'followup'
type FollowUpState = 'overdue' | 'today' | null
type EnquiryFilters = {
  search: string
  status: StatusFilter
  sort: EnquirySort
  dueOnly: boolean
}

const statusFilters: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'new', label: 'New' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'quoted', label: 'Quoted' },
  { value: 'won', label: 'Won' },
  { value: 'lost', label: 'Lost' },
]

const statusColors: Record<string, string> = {
  new: 'border-blue-200 bg-blue-50 text-blue-800',
  contacted: 'border-red-200 bg-red-50 text-red-800',
  quoted: 'border-violet-200 bg-violet-50 text-violet-800',
  won: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  lost: 'border-slate-200 bg-slate-100 text-slate-700',
  converted: 'border-green-200 bg-green-50 text-green-800',
  closed: 'border-slate-200 bg-slate-100 text-slate-700',
}

const statusActiveColors: Record<StatusFilter, string> = {
  all: 'border-green-primary bg-green-primary text-white',
  new: 'border-blue-300 bg-blue-50 text-blue-900',
  contacted: 'border-red-300 bg-red-50 text-red-900',
  quoted: 'border-violet-300 bg-violet-50 text-violet-900',
  won: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  lost: 'border-slate-300 bg-slate-100 text-slate-800',
}

const statusMarkerColors: Record<string, string> = {
  all: 'bg-green-primary',
  new: 'bg-blue-500',
  contacted: 'bg-red-500',
  quoted: 'bg-violet-500',
  won: 'bg-emerald-500',
  lost: 'bg-slate-500',
  converted: 'bg-green-600',
  closed: 'bg-slate-500',
}

const statusAccentColors: Record<string, string> = {
  new: 'border-l-blue-500',
  contacted: 'border-l-red-500',
  quoted: 'border-l-violet-500',
  won: 'border-l-emerald-500',
  lost: 'border-l-slate-400',
  converted: 'border-l-green-600',
  closed: 'border-l-slate-400',
}

function isStatusFilter(value: string | undefined): value is StatusFilter {
  return statusFilters.some((filter) => filter.value === value)
}

function isEnquirySort(value: string | undefined): value is EnquirySort {
  return value === 'newest' || value === 'quantity' || value === 'followup'
}

function writeFiltersToUrl(filters: EnquiryFilters) {
  const params = new URLSearchParams(window.location.search)
  const values: Record<string, string | null> = {
    q: filters.search.trim() || null,
    status: filters.status === 'all' ? null : filters.status,
    sort: filters.sort === 'newest' ? null : filters.sort,
    due: filters.dueOnly ? '1' : null,
  }

  for (const [key, value] of Object.entries(values)) {
    if (value) params.set(key, value)
    else params.delete(key)
  }

  const query = params.toString()
  window.history.replaceState(
    null,
    '',
    `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`
  )
}

function titleCase(value: string) {
  return value.trim().replace(/\b[\p{L}\p{N}'&.-]+\b/gu, (word) => {
    if (word.length <= 4 && word === word.toLocaleUpperCase('en-IN')) return word
    return `${word[0].toLocaleUpperCase('en-IN')}${word.slice(1).toLocaleLowerCase('en-IN')}`
  })
}

function formatQuantity(value: string) {
  return value.replace(/\d+(?:,\d{3})*(?:\.\d+)?/g, (match) => {
    const quantity = Number(match.replace(/,/g, ''))
    return Number.isFinite(quantity)
      ? new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(quantity)
      : match
  })
}

function getQuantityValue(value: string) {
  const match = value.replace(/,/g, '').match(/\d+(?:\.\d+)?/)
  return match ? Number(match[0]) : -1
}

function formatDate(value: string | null) {
  if (!value) return '—'
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T00:00:00+05:30`)
    : new Date(value)
  if (Number.isNaN(date.valueOf())) return '—'
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }).format(date)
}

function getFollowUpState(enquiry: BusinessEnquiry, today: string): FollowUpState {
  if (!today || !enquiry.follow_up_at || enquiry.status === 'won' || enquiry.status === 'lost') return null
  if (enquiry.follow_up_at < today) return 'overdue'
  return enquiry.follow_up_at === today ? 'today' : null
}

function followUpLabel(enquiry: BusinessEnquiry, today: string) {
  const state = getFollowUpState(enquiry, today)
  if (state === 'overdue') return 'Overdue'
  if (state === 'today') return 'Due today'
  return null
}

function getWhatsAppNumber(phone: string) {
  let digits = phone.replace(/\D/g, '')
  if (digits.startsWith('00')) digits = digits.slice(2)
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1)
  if (digits.length === 10) digits = `91${digits}`
  return digits
}

function StatusBadge({ status }: { status: BusinessEnquiry['status'] }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
      statusColors[status] ?? 'border-slate-200 bg-slate-100 text-slate-700'
    }`}>
      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${statusMarkerColors[status] ?? 'bg-slate-500'}`} />
      {titleCase(status)}
    </span>
  )
}

function EnquiryControls({
  enquiry,
  onSaved,
}: {
  enquiry: BusinessEnquiry
  onSaved: (updated: BusinessEnquiry) => void
}) {
  const [status, setStatus] = useState<BusinessEnquiry['status']>(enquiry.status)
  const [notes, setNotes] = useState(enquiry.admin_notes ?? '')
  const [followUp, setFollowUp] = useState(enquiry.follow_up_at ?? '')
  const [gstin, setGstin] = useState(enquiry.buyer_gstin ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const isDirty =
    status !== enquiry.status ||
    (notes.trim() || null) !== enquiry.admin_notes ||
    (followUp || null) !== enquiry.follow_up_at ||
    (gstin.trim().toUpperCase() || null) !== enquiry.buyer_gstin

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!isDirty || saving) return

    setSaving(true)
    setError('')
    const changedFields = [
      status !== enquiry.status ? `status changed to ${titleCase(status)}` : null,
      (notes.trim() || null) !== enquiry.admin_notes ? 'internal notes updated' : null,
      (followUp || null) !== enquiry.follow_up_at ? 'follow-up date updated' : null,
      (gstin.trim().toUpperCase() || null) !== enquiry.buyer_gstin ? 'buyer GSTIN updated' : null,
    ].filter((field): field is string => field !== null)
    try {
      const response = await fetchAdminMutation(`/api/admin/enquiries/${enquiry.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          admin_notes: notes.trim() || null,
          follow_up_at: followUp || null,
          buyer_gstin: gstin.trim().toUpperCase() || null,
        }),
      }, {
        title: status !== enquiry.status ? 'Enquiry status updated' : 'Enquiry details updated',
        description: `${enquiry.company_name}: ${changedFields.join(', ')}.`,
      })
      const result = await response.json() as { enquiry?: BusinessEnquiry; error?: string }
      if (!response.ok || !result.enquiry) {
        throw new Error(result.error || 'Could not update this enquiry.')
      }

      setStatus(result.enquiry.status)
      setNotes(result.enquiry.admin_notes ?? '')
      setFollowUp(result.enquiry.follow_up_at ?? '')
      setGstin(result.enquiry.buyer_gstin ?? '')
      onSaved(result.enquiry)
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not update this enquiry.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={(event) => void save(event)} className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
      <div>
        <h3 className="text-sm font-semibold text-navy-dark">Update enquiry</h3>
        <p className="mt-1 text-xs text-slate-500">Set the lead status and follow-up, or add internal notes.</p>
      </div>
      {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="block text-xs font-medium text-navy-dark">
          Status
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value as BusinessEnquiry['status'])}
            className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none transition focus:border-green-primary focus:ring-2 focus:ring-green-primary/15"
          >
            {['new', 'contacted', 'quoted', 'won', 'lost', ...(status === 'converted' || status === 'closed' ? [status] : [])].map((option) => (
              <option key={option} value={option}>{titleCase(option)}</option>
            ))}
          </select>
        </label>
        <label className="block text-xs font-medium text-navy-dark">
          Follow-up date
          <input
            type="date"
            value={followUp}
            onChange={(event) => setFollowUp(event.target.value)}
            className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none transition focus:border-green-primary focus:ring-2 focus:ring-green-primary/15"
          />
        </label>
        <label className="block text-xs font-medium text-navy-dark">
          Buyer GSTIN (optional)
          <input
            value={gstin}
            onChange={(event) => setGstin(event.target.value.toUpperCase())}
            maxLength={15}
            className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm uppercase outline-none transition focus:border-green-primary focus:ring-2 focus:ring-green-primary/15"
          />
        </label>
      </div>
      <label className="block text-xs font-medium text-navy-dark">
        Add or edit admin notes
        <textarea
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          maxLength={5000}
          rows={3}
          className="mt-1 block w-full resize-y rounded-lg border border-slate-300 bg-white p-3 text-sm outline-none transition focus:border-green-primary focus:ring-2 focus:ring-green-primary/15"
        />
      </label>
      <div className="flex justify-end">
        <button
          type="submit"
          disabled={!isDirty || saving}
          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-navy-dark transition hover:border-green-primary hover:bg-green-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Save aria-hidden="true" size={14} />
          {saving ? 'Saving…' : 'Save updates'}
        </button>
      </div>
    </form>
  )
}

function EnquiryCard({
  enquiry,
  today,
  expanded,
  onToggle,
  onSaved,
  showToast,
}: {
  enquiry: BusinessEnquiry
  today: string
  expanded: boolean
  onToggle: () => void
  onSaved: (updated: BusinessEnquiry) => void
  showToast: (message: string) => void
}) {
  const [copyError, setCopyError] = useState('')
  const companyName = titleCase(enquiry.company_name)
  const dueLabel = followUpLabel(enquiry, today)
  const detailsId = `enquiry-details-${enquiry.id}`
  const whatsappNumber = getWhatsAppNumber(enquiry.phone)
  const whatsappText = `Hello ${titleCase(enquiry.contact_person)}, I'm following up about your B2B enquiry for ${companyName}.`
  const whatsappUrl = whatsappNumber
    ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(whatsappText)}`
    : null

  async function copyValue(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value)
      setCopyError('')
      showToast(`${label} copied`)
    } catch {
      setCopyError(`Could not copy the ${label.toLowerCase()}. Please select and copy it manually.`)
    }
  }

  return (
    <article className={`overflow-hidden rounded-2xl border border-l-4 bg-white shadow-sm transition-shadow hover:shadow-md ${
      statusAccentColors[enquiry.status] ?? 'border-l-slate-400'
    } ${dueLabel === 'Overdue' ? 'border-red-200' : dueLabel === 'Due today' ? 'border-amber-200' : 'border-silver'}`}>
      <button
        type="button"
        aria-label={`${expanded ? 'Collapse' : 'Expand'} enquiry for ${companyName}`}
        aria-expanded={expanded}
        aria-controls={detailsId}
        onClick={onToggle}
        className="group w-full p-4 text-left transition-colors hover:bg-slate-50/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-green-primary sm:px-5 sm:py-4"
      >
        <span className="flex min-w-0 items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-green-50 text-green-primary">
            <Building2 aria-hidden="true" size={19} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="truncate text-base font-semibold tracking-tight text-navy-dark">{companyName}</span>
              <span className="inline-flex min-w-0 items-center gap-1 text-xs text-slate-600">
                <UserRound aria-hidden="true" size={13} className="shrink-0 text-slate-400" />
                <span className="truncate">{enquiry.contact_person.trim() ? titleCase(enquiry.contact_person) : 'Contact not provided'}</span>
              </span>
            </span>
            <span className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 lg:grid-cols-5">
              <span className="min-w-0">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">Business type</span>
                <span className="mt-0.5 block truncate text-xs font-medium text-slate-700">{titleCase(enquiry.business_type)}</span>
              </span>
              <span className="min-w-0">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">Location</span>
                <span className="mt-0.5 flex items-center gap-1 truncate text-xs font-medium text-slate-700">
                  <MapPin aria-hidden="true" size={12} className="shrink-0 text-slate-400" /> {titleCase(enquiry.location)}
                </span>
              </span>
              <span className="min-w-0">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">Requested quantity</span>
                <span className="mt-0.5 flex items-center gap-1 text-xs font-semibold tabular-nums text-navy-dark">
                  <Package aria-hidden="true" size={12} className="text-slate-400" /> {formatQuantity(enquiry.quantity)}
                </span>
              </span>
              <span className="min-w-0">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">Follow-up</span>
                <span className={`mt-0.5 block truncate text-xs font-medium ${
                  dueLabel === 'Overdue' ? 'text-red-700' : dueLabel === 'Due today' ? 'text-amber-700' : 'text-slate-700'
                }`}>{formatDate(enquiry.follow_up_at)}</span>
              </span>
              <span className="min-w-0">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">Received</span>
                <span className="mt-0.5 block truncate text-xs font-medium text-slate-700">{formatDate(enquiry.created_at)}</span>
              </span>
            </span>
          </span>
          <span className="ml-1 flex shrink-0 flex-col items-end gap-2">
            <span className="flex items-center gap-2">
              {dueLabel && (
                <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                  dueLabel === 'Overdue' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'
                }`}>
                  {dueLabel}
                </span>
              )}
              <StatusBadge status={enquiry.status} />
            </span>
            <span className="mt-1 flex h-7 w-7 items-center justify-center rounded-full text-slate-500 transition-colors group-hover:bg-white group-hover:text-navy-dark">
              {expanded
                ? <ChevronUp aria-hidden="true" size={17} />
                : <ChevronDown aria-hidden="true" size={17} />}
            </span>
          </span>
        </span>
      </button>

      {expanded && (
        <div id={detailsId} className="space-y-4 border-t border-slate-100 bg-slate-50/60 p-4 sm:p-5">
          <section className="grid gap-3 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Contact information</h3>
              <p className="mt-2 text-sm font-semibold text-navy-dark">{enquiry.contact_person.trim() ? titleCase(enquiry.contact_person) : 'Contact person not provided'}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <a href={`tel:${enquiry.phone.replace(/[^\d+]/g, '')}`} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-navy-dark transition hover:border-green-primary hover:bg-green-50">
                  <Phone aria-hidden="true" size={14} className="text-green-primary" /> {enquiry.phone}
                </a>
                <button type="button" onClick={() => void copyValue(enquiry.phone, 'Phone number')} aria-label="Copy phone number" className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-navy-dark">
                  <Copy aria-hidden="true" size={14} />
                </button>
                <a href={`mailto:${enquiry.email}`} className="inline-flex min-h-10 min-w-0 max-w-full items-center gap-2 break-all rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-navy-dark transition hover:border-green-primary hover:bg-green-50">
                  <Mail aria-hidden="true" size={14} className="shrink-0 text-green-primary" /> {enquiry.email}
                </a>
                <button type="button" onClick={() => void copyValue(enquiry.email, 'Email address')} aria-label="Copy email address" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-navy-dark">
                  <Copy aria-hidden="true" size={14} />
                </button>
                {whatsappUrl ? (
                  <a href={whatsappUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-sm font-semibold text-emerald-800 hover:bg-emerald-100">
                    <MessageCircle aria-hidden="true" size={15} /> WhatsApp
                  </a>
                ) : (
                  <span className="text-xs text-slate-500">WhatsApp unavailable for this phone number</span>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Enquiry details</h3>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                <div><dt className="text-xs text-slate-500">Business type</dt><dd className="mt-0.5 font-medium text-navy-dark">{titleCase(enquiry.business_type)}</dd></div>
                <div><dt className="text-xs text-slate-500">Location</dt><dd className="mt-0.5 font-medium text-navy-dark">{titleCase(enquiry.location)}</dd></div>
                <div><dt className="text-xs text-slate-500">Requested quantity</dt><dd className="mt-0.5 font-semibold tabular-nums text-navy-dark">{formatQuantity(enquiry.quantity)}</dd></div>
                <div><dt className="text-xs text-slate-500">Buyer GSTIN</dt><dd className="mt-0.5 font-medium text-navy-dark">{enquiry.buyer_gstin || 'Not provided'}</dd></div>
                <div><dt className="text-xs text-slate-500">Received</dt><dd className="mt-0.5 font-medium text-navy-dark">{formatDate(enquiry.created_at)}</dd></div>
                <div><dt className="text-xs text-slate-500">Follow-up date</dt><dd className="mt-0.5 font-medium text-navy-dark">{formatDate(enquiry.follow_up_at)}</dd></div>
              </dl>
            </div>
          </section>
          {copyError && <p role="alert" className="text-xs text-red-700">{copyError}</p>}

          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Customer message</h3>
            <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-navy-dark">
              {enquiry.requirements?.trim() || <span className="text-slate-500">No message from customer</span>}
            </p>
          </section>

          <section className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-900">Previously saved admin notes</h3>
            <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-amber-950">
              {enquiry.admin_notes?.trim() || <span className="text-slate-500">No saved admin notes yet</span>}
            </p>
          </section>

          <div className="flex flex-wrap items-center justify-between gap-2 border-y border-slate-200 py-3">
            <div className="flex flex-wrap gap-2">
            <Link
              href={`/admin/quotes/new?enquiry_id=${encodeURIComponent(enquiry.id)}`}
              className="inline-flex min-h-10 items-center rounded-lg bg-green-primary px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-green-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary focus-visible:ring-offset-2"
            >
              Create quote
            </Link>
            <Link
              href={`/admin/quotes?enquiry_id=${encodeURIComponent(enquiry.id)}`}
              className="inline-flex min-h-10 items-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-navy-dark transition hover:bg-slate-50"
            >
              View quotes
            </Link>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
              <CalendarDays aria-hidden="true" size={14} />
              Enquiry ID <span className="font-mono">{enquiry.id.slice(0, 8)}</span>
            </span>
          </div>

          <EnquiryControls
            key={`${enquiry.status}-${enquiry.follow_up_at ?? ''}-${enquiry.buyer_gstin ?? ''}-${enquiry.admin_notes ?? ''}`}
            enquiry={enquiry}
            onSaved={onSaved}
          />
        </div>
      )}
    </article>
  )
}

async function fetchEnquiryById(id: string): Promise<BusinessEnquiry | null> {
  const supabase = createClient()
  const { data, error } = await supabase
    .from('business_enquiries')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  if (error) throw error
  return data
}

export default function EnquiriesLiveView({
  initialEnquiries,
  initialFilters,
  initialToday,
}: {
  initialEnquiries: BusinessEnquiry[]
  initialFilters: { search: string; status: string; sort: string; dueOnly: boolean }
  initialToday: string
}) {
  const [enquiries, setEnquiries] = useInitialRows(initialEnquiries)
  const [search, setSearch] = useState(initialFilters.search)
  const [status, setStatus] = useState<StatusFilter>(isStatusFilter(initialFilters.status) ? initialFilters.status : 'all')
  const [sort, setSort] = useState<EnquirySort>(isEnquirySort(initialFilters.sort) ? initialFilters.sort : 'newest')
  const [dueOnly, setDueOnly] = useState(initialFilters.dueOnly)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const today = initialToday
  const { showToast, toast } = useAdminRealtimeToast()

  const updateUrl = useCallback((next: EnquiryFilters) => writeFiltersToUrl(next), [])

  const refetchEnquiries = useCallback(async () => {
    const supabase = createClient()
    const { data, error } = await supabase
      .from('business_enquiries')
      .select('*')
      .order('created_at', { ascending: false })

    if (error) throw error
    setEnquiries(data ?? [])
  }, [setEnquiries])

  const handleRealtimeChange = useCallback(async (change: AdminRealtimeChange) => {
    if (change.event === 'DELETE') {
      const id = change.oldRecord?.id
      if (typeof id === 'string') {
        setEnquiries((current) => current.filter((enquiry) => enquiry.id !== id))
      } else {
        console.error('Realtime enquiry DELETE did not include the old row ID:', change)
      }
      return
    }

    const id = change.record?.id
    if (typeof id !== 'string') {
      console.error('Realtime enquiry event did not include an enquiry ID:', change)
      return
    }

    const enquiry = await fetchEnquiryById(id)
    if (!enquiry) {
      setEnquiries((current) => current.filter((existing) => existing.id !== id))
      return
    }

    setEnquiries((current) => {
      const existingIndex = current.findIndex((existing) => existing.id === enquiry.id)
      if (change.event === 'UPDATE' && existingIndex >= 0) {
        const next = [...current]
        next[existingIndex] = enquiry
        return next
      }
      return [enquiry, ...current.filter((existing) => existing.id !== enquiry.id)]
    })
  }, [setEnquiries])

  const listeners = useMemo<AdminRealtimeListener[]>(() => [
    {
      id: 'enquiry-row-changes',
      source: 'postgres_changes',
      table: 'business_enquiries',
      events: ['INSERT', 'UPDATE'],
      onChange: handleRealtimeChange,
    },
    {
      id: 'enquiry-deletes',
      source: 'broadcast',
      table: 'business_enquiries',
      events: ['DELETE'],
      onChange: handleRealtimeChange,
    },
  ], [handleRealtimeChange])

  useRealtimeTable({
    channelName: 'admin:enquiries',
    listeners,
    onConnectionError: refetchEnquiries,
  })

  const filters: EnquiryFilters = { search, status, sort, dueOnly }
  const updateSearch = (value: string) => {
    setSearch(value)
    updateUrl({ ...filters, search: value })
  }
  const updateStatus = (value: StatusFilter) => {
    setStatus(value)
    updateUrl({ ...filters, status: value })
  }
  const updateSort = (value: EnquirySort) => {
    setSort(value)
    updateUrl({ ...filters, sort: value })
  }
  const toggleDueOnly = () => {
    const nextDueOnly = !dueOnly
    setDueOnly(nextDueOnly)
    updateUrl({ ...filters, dueOnly: nextDueOnly })
  }
  const clearFilters = () => {
    const cleared: EnquiryFilters = { search: '', status: 'all', sort: 'newest', dueOnly: false }
    setSearch(cleared.search)
    setStatus(cleared.status)
    setSort(cleared.sort)
    setDueOnly(cleared.dueOnly)
    updateUrl(cleared)
  }

  const statusCounts = useMemo(() => {
    const counts: Record<StatusFilter, number> = {
      all: enquiries.length,
      new: 0,
      contacted: 0,
      quoted: 0,
      won: 0,
      lost: 0,
    }
    for (const filter of statusFilters) {
      if (filter.value !== 'all') {
        counts[filter.value] = enquiries.filter((enquiry) => enquiry.status === filter.value).length
      }
    }
    return counts
  }, [enquiries])

  const dueCount = useMemo(
    () => enquiries.filter((enquiry) => getFollowUpState(enquiry, today) !== null).length,
    [enquiries, today]
  )
  const searchTerm = search.trim().toLocaleLowerCase('en-IN')
  const filteredEnquiries = enquiries.filter((enquiry) => {
    const matchesStatus = status === 'all' || enquiry.status === status
    const matchesSearch = !searchTerm || [
      enquiry.company_name,
      enquiry.phone,
      enquiry.email,
    ].some((value) => value.toLocaleLowerCase('en-IN').includes(searchTerm))
    const matchesDue = !dueOnly || getFollowUpState(enquiry, today) !== null
    return matchesStatus && matchesSearch && matchesDue
  })

  const sortedEnquiries = [...filteredEnquiries].sort((left, right) => {
    const leftDue = getFollowUpState(left, today) !== null
    const rightDue = getFollowUpState(right, today) !== null
    if (leftDue !== rightDue) return leftDue ? -1 : 1

    if (sort === 'quantity') return getQuantityValue(right.quantity) - getQuantityValue(left.quantity)
    if (sort === 'followup') {
      const leftDate = left.follow_up_at ?? '9999-12-31'
      const rightDate = right.follow_up_at ?? '9999-12-31'
      const followUpDifference = leftDate.localeCompare(rightDate)
      if (followUpDifference !== 0) return followUpDifference
    }
    return new Date(right.created_at).getTime() - new Date(left.created_at).getTime()
  })

  return (
    <div className="space-y-5">
      {toast}
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-navy-dark sm:text-2xl">B2B enquiries</h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage business leads, customer details, follow-ups, and quote progress.
          </p>
        </div>
        <p className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600">
          Showing <span className="font-semibold text-slate-900">{sortedEnquiries.length}</span> of {enquiries.length}
        </p>
      </header>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <nav aria-label="Filter enquiries by status" className="flex gap-2 overflow-x-auto p-3 sm:p-4">
          {statusFilters.map((filter) => {
            const active = status === filter.value
            return (
              <button
                key={filter.value}
                type="button"
                aria-pressed={active}
                onClick={() => updateStatus(filter.value)}
                className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-xl border px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary ${
                  active
                    ? statusActiveColors[filter.value]
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                {filter.value !== 'all' && <span aria-hidden="true" className={`h-2 w-2 rounded-full ${statusMarkerColors[filter.value]}`} />}
                {filter.label}
                <span className={`rounded-md px-1.5 py-0.5 text-xs tabular-nums ${
                  active
                    ? filter.value === 'all' ? 'bg-white/20 text-white' : 'bg-white/80 text-current'
                    : 'bg-slate-100 text-slate-600'
                }`}>
                  {statusCounts[filter.value]}
                </span>
              </button>
            )
          })}
        </nav>

        <div className="grid gap-3 border-t border-slate-100 bg-slate-50/70 p-3 sm:grid-cols-[minmax(0,1fr)_12rem_auto] sm:items-end sm:p-4">
          <label className="block min-w-0 text-xs font-semibold text-slate-600">
            Search enquiries
            <span className="relative mt-1.5 block">
              <Search aria-hidden="true" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(event) => updateSearch(event.target.value)}
                placeholder="Company, phone, or email"
                className="min-h-11 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm font-normal text-navy-dark outline-none transition focus:border-green-primary focus:ring-2 focus:ring-green-primary/15"
              />
            </span>
          </label>
          <label className="block text-xs font-semibold text-slate-600">
            Sort by
            <select
              value={sort}
              onChange={(event) => updateSort(event.target.value as EnquirySort)}
              className="mt-1.5 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-normal text-navy-dark outline-none transition focus:border-green-primary focus:ring-2 focus:ring-green-primary/15"
            >
              <option value="newest">Newest</option>
              <option value="quantity">Highest quantity</option>
              <option value="followup">Nearest follow-up</option>
            </select>
          </label>
          <button
            type="button"
            aria-pressed={dueOnly}
            onClick={toggleDueOnly}
            className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 ${
              dueOnly
                ? 'border-red-300 bg-red-50 text-red-800'
                : 'border-slate-300 bg-white text-slate-700 hover:border-red-200 hover:bg-red-50 hover:text-red-800'
            }`}
          >
            Follow-ups due
            <span className="rounded-md bg-white/80 px-1.5 py-0.5 text-xs tabular-nums">{dueCount}</span>
          </button>
        </div>
      </section>

      {enquiries.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100">
            <MessageSquare aria-hidden="true" size={22} className="text-slate-500" />
          </span>
          <h2 className="text-sm font-semibold text-navy-dark">No enquiries yet</h2>
          <p className="mt-1 text-sm text-slate-500">New business enquiries will appear here.</p>
        </div>
      ) : sortedEnquiries.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100">
            <Search aria-hidden="true" size={22} className="text-slate-500" />
          </span>
          <h2 className="text-sm font-semibold text-navy-dark">No enquiries match these filters</h2>
          <p className="mt-1 text-sm text-slate-500">Try another search or clear the selected filters.</p>
          <button type="button" onClick={clearFilters} className="mt-4 min-h-10 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-navy-dark transition hover:bg-slate-50">
            Clear filters
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {sortedEnquiries.map((enquiry) => (
            <EnquiryCard
              key={enquiry.id}
              enquiry={enquiry}
              today={today}
              expanded={expandedId === enquiry.id}
              onToggle={() => setExpandedId((current) => current === enquiry.id ? null : enquiry.id)}
              onSaved={(updated) => setEnquiries((current) => current.map((item) => item.id === updated.id ? updated : item))}
              showToast={showToast}
            />
          ))}
        </div>
      )}
    </div>
  )
}
