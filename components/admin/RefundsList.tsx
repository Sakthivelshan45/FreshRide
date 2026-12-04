'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Check, LoaderCircle, X } from 'lucide-react'
import { EmptyState, Skeleton, StatusBadge } from '@/components/admin/AdminPrimitives'
import { formatPrice } from '@/lib/utils/helpers'
import type { Database } from '@/types/database'
import { fetchAdminMutation } from '@/lib/admin/admin-toast'

type Refund = Database['public']['Tables']['refunds']['Row'] & {
  order: {
    id: string
    order_number: string
    customer_name: string
    customer_email: string
    payment_method: 'razorpay' | 'cod'
    created_at: string
  } | null
  credit_note: { id: string; credit_note_number: string } | null
  decision_by: { id: string; full_name: string | null; admin_role: string | null } | null
}

const statuses = [
  { value: '', label: 'All statuses' },
  { value: 'requested', label: 'Requested' },
  { value: 'approved', label: 'Approved' },
  { value: 'refunded', label: 'Refunded' },
  { value: 'rejected', label: 'Rejected' },
] as const

export default function RefundsList({ owner }: { owner: boolean }) {
  const [status, setStatus] = useState('')
  const [refunds, setRefunds] = useState<Refund[]>([])
  const [loading, setLoading] = useState(true)
  const [updating, setUpdating] = useState('')
  const [paymentReferences, setPaymentReferences] = useState<Record<string, string>>({})
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    const params = status ? `?status=${status}` : ''
    fetch(`/api/admin/refunds${params}`, { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        const result = await response.json() as { refunds?: Refund[]; error?: string }
        if (!response.ok || !result.refunds) throw new Error(result.error || 'Could not load refund requests.')
        setRefunds(result.refunds)
      })
      .catch((loadError: unknown) => {
        if (!controller.signal.aborted) {
          setError(loadError instanceof Error ? loadError.message : 'Could not load refund requests.')
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [status])

  async function updateRefund(
    refund: Refund,
    nextStatus: 'approved' | 'refunded' | 'rejected',
    paymentReference?: string
  ) {
    if (nextStatus === 'refunded' && !window.confirm('Confirm that you completed the refund outside FreshRide and entered its payment reference. A GST credit note will be created when an invoice exists.')) return
    setUpdating(refund.id)
    setError('')
    const orderLabel = refund.order ? `Order #${refund.order.order_number}` : 'The order'
    const actionLabels = {
      approved: { title: 'Refund approved', description: 'was approved.' },
      refunded: { title: 'Refund issued', description: 'was marked as refunded.' },
      rejected: { title: 'Refund rejected', description: 'was rejected.' },
    } as const
    try {
      const response = await fetchAdminMutation('/api/admin/refunds', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          refund_id: refund.id,
          status: nextStatus,
          ...(paymentReference ? { payment_reference: paymentReference.trim() } : {}),
        }),
      }, {
        title: actionLabels[nextStatus].title,
        description: `${orderLabel}'s refund request ${actionLabels[nextStatus].description}`,
      })
      const result = await response.json() as { error?: string; details?: string }
      if (!response.ok) {
        const message = result.error || 'Could not update this refund.'
        throw new Error(result.details ? `${message} Details: ${result.details}` : message)
      }
      const params = status ? `?status=${status}` : ''
      const refresh = await fetch(`/api/admin/refunds${params}`, { cache: 'no-store' })
      const refreshed = await refresh.json() as { refunds?: Refund[]; error?: string }
      if (!refresh.ok || !refreshed.refunds) throw new Error(refreshed.error || 'Refund status changed, but the list could not be refreshed.')
      setRefunds(refreshed.refunds)
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Could not update this refund.')
    } finally {
      setUpdating('')
    }
  }

  const renderActions = (refund: Refund) => (
    <div className="flex flex-wrap items-center gap-2">
      {refund.status === 'requested' && (
        <>
          <button type="button" onClick={() => updateRefund(refund, 'approved')} disabled={updating === refund.id} className="inline-flex min-h-9 items-center gap-1 rounded-md bg-emerald-50 px-2.5 text-xs font-medium text-emerald-900 hover:bg-emerald-100 disabled:opacity-50"><Check size={14} aria-hidden="true" /> Approve</button>
          <button type="button" onClick={() => updateRefund(refund, 'rejected')} disabled={updating === refund.id} className="inline-flex min-h-9 items-center gap-1 rounded-md bg-red-50 px-2.5 text-xs font-medium text-red-900 hover:bg-red-100 disabled:opacity-50"><X size={14} aria-hidden="true" /> Reject</button>
        </>
      )}
      {refund.status === 'approved' && (
        <div className="w-full max-w-sm space-y-2">
          <p className="text-xs leading-5 text-slate-600">After any required return inspection, complete the payout manually and enter its Razorpay refund ID or bank/UPI reference.</p>
          <input
            type="text"
            required
            maxLength={160}
            aria-label={`Payment reference for order ${refund.order?.order_number ?? ''}`}
            value={paymentReferences[refund.id] ?? ''}
            onChange={(event) => setPaymentReferences((current) => ({ ...current, [refund.id]: event.target.value }))}
            placeholder="Payment reference"
            className="min-h-10 w-full rounded-md border border-[#DDE5DE] px-3 text-xs outline-none focus:border-[#2F6B52] focus:ring-2 focus:ring-[#2F6B52]/15"
          />
          <button
            type="button"
            onClick={() => updateRefund(refund, 'refunded', paymentReferences[refund.id])}
            disabled={updating === refund.id || !paymentReferences[refund.id]?.trim()}
            className="inline-flex min-h-9 items-center gap-1 rounded-md bg-[#EEF5F0] px-2.5 text-xs font-medium text-[#1F4D3A] hover:bg-[#e2eee5] disabled:opacity-50"
          >
            {updating === refund.id && <LoaderCircle aria-hidden="true" size={13} className="animate-spin" />}
            Record completed payout
          </button>
        </div>
      )}
      {refund.credit_note && owner && (
        <Link href={`/admin/credit-notes/${refund.credit_note.id}`} className="text-xs font-medium text-[#1F4D3A] underline underline-offset-2">{refund.credit_note.credit_note_number}</Link>
      )}
    </div>
  )

  return (
    <div className="space-y-4">
      <label className="block max-w-xs text-sm font-medium text-[#183628]">
        Filter by status
        <select value={status} onChange={(event) => { setLoading(true); setError(''); setStatus(event.target.value) }} className="mt-1.5 min-h-11 w-full rounded-lg border border-[#DDE5DE] bg-white px-3 text-sm outline-none focus:border-[#2F6B52] focus:ring-2 focus:ring-[#2F6B52]/15">
          {statuses.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
      </label>
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {loading ? (
        <div className="space-y-3 rounded-xl border border-[#E2E9E4] bg-white p-4" aria-label="Loading refunds">
          {Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="h-10 w-full" />)}
        </div>
      ) : refunds.length === 0 ? (
        <EmptyState title="No refund requests" description="Customer return requests and paid order cancellations will appear here." />
      ) : (
        <>
          <p className="text-xs text-slate-500" aria-live="polite">{refunds.length} {refunds.length === 1 ? 'refund record' : 'refund records'}</p>
          <div className="space-y-3 lg:hidden">
            {refunds.map((refund, index) => (
              <article key={refund.id} className="min-w-0 overflow-hidden rounded-xl border border-[#E2E9E4] bg-white p-4 shadow-[0_1px_2px_rgba(20,50,35,0.04)]">
                <p className="mb-2 text-[11px] font-medium tabular-nums text-slate-500">Record {index + 1} of {refunds.length}</p>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="break-all text-sm font-semibold text-[#183628]">#{refund.order?.order_number ?? 'Unknown'}</p>
                    <p className="mt-1 truncate text-sm text-slate-600">{refund.order?.customer_name ?? 'Customer unavailable'}</p>
                  </div>
                  <StatusBadge status={refund.status} />
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-3 border-y border-[#E8EEE9] py-3 text-xs">
                  <div className="min-w-0">
                    <dt className="text-slate-500">Amount</dt>
                    <dd className="mt-1 font-semibold text-[#183628]">{formatPrice(refund.amount_paise / 100)}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-slate-500">Payment</dt>
                    <dd className="mt-1 uppercase text-[#183628]">{refund.order?.payment_method ?? '—'}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-slate-500">Order date</dt>
                    <dd className="mt-1 text-[#183628]">{refund.order ? new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }).format(new Date(refund.order.created_at)) : '—'}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-slate-500">Request date</dt>
                    <dd className="mt-1 text-[#183628]">{new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }).format(new Date(refund.created_at))}</dd>
                  </div>
                  <div className="col-span-2 min-w-0">
                    <dt className="text-slate-500">Decision by</dt>
                    <dd className="mt-1 text-[#183628]">
                      {refund.decision_by
                        ? `${refund.decision_by.full_name?.trim() || 'Admin account'} · ${refund.decision_by.admin_role ?? 'Owner'}`
                        : refund.status === 'requested' ? 'Awaiting review' : 'Not recorded'}
                    </dd>
                  </div>
                  {refund.payment_reference && (
                    <div className="col-span-2 min-w-0">
                      <dt className="text-slate-500">Payment reference</dt>
                      <dd className="mt-1 break-all text-[#183628]">{refund.payment_reference}</dd>
                    </div>
                  )}
                </dl>
                <div className="mt-3 min-w-0">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Reason</h3>
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-[#183628]">{refund.reason}</p>
                </div>
                <div className="mt-4 border-t border-[#E8EEE9] pt-3">{renderActions(refund)}</div>
              </article>
            ))}
          </div>

          <div className="hidden lg:block">
            <p className="mb-2 text-xs text-slate-500">Scroll horizontally to view all refund details.</p>
            <div className="overflow-x-auto overscroll-x-contain rounded-xl border border-[#E2E9E4] bg-white">
              <table className="w-full min-w-[1320px] table-fixed border-collapse text-left text-sm">
                <caption className="sr-only">Refund requests</caption>
                <thead className="bg-[#F5F8F5] text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <tr>
                    <th scope="col" className="w-12 px-3 py-3 text-right">#</th>
                    <th scope="col" className="w-44 px-3 py-3">Order</th>
                    <th scope="col" className="w-44 px-3 py-3">Customer</th>
                    <th scope="col" className="w-24 px-3 py-3">Payment</th>
                    <th scope="col" className="w-32 px-3 py-3">Order date</th>
                    <th scope="col" className="w-28 px-3 py-3">Amount</th>
                    <th scope="col" className="w-64 px-3 py-3">Reason</th>
                    <th scope="col" className="w-32 px-3 py-3">Request date</th>
                    <th scope="col" className="w-28 px-3 py-3">Status</th>
                    <th scope="col" className="w-40 px-3 py-3">Decision by</th>
                    <th scope="col" className="w-44 px-3 py-3">Reference</th>
                    <th scope="col" className="w-64 px-3 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8EEE9]">
                  {refunds.map((refund, index) => (
                    <tr key={refund.id} className="align-top text-[#183628]">
                      <td className="px-3 py-3 text-right text-xs tabular-nums text-slate-500">{index + 1}</td>
                      <td className="break-all px-3 py-3 font-medium">#{refund.order?.order_number ?? 'Unknown'}</td>
                      <td className="break-words px-3 py-3">{refund.order?.customer_name ?? 'Customer unavailable'}</td>
                      <td className="px-3 py-3 uppercase">{refund.order?.payment_method ?? '—'}</td>
                      <td className="px-3 py-3">{refund.order ? new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }).format(new Date(refund.order.created_at)) : '—'}</td>
                      <td className="px-3 py-3 font-semibold">{formatPrice(refund.amount_paise / 100)}</td>
                      <td className="px-3 py-3">
                        <details className="group">
                          <summary className="cursor-pointer break-words leading-5 marker:text-[#2F6B52] group-open:mb-2">
                            <span className="line-clamp-3">{refund.reason}</span>
                            <span className="mt-1 block text-[11px] font-medium text-[#2F6B52] group-open:hidden">Read full reason</span>
                          </summary>
                          <p className="whitespace-pre-wrap break-words text-xs leading-5 text-slate-600">{refund.reason}</p>
                        </details>
                      </td>
                      <td className="px-3 py-3">{new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }).format(new Date(refund.created_at))}</td>
                      <td className="px-3 py-3"><StatusBadge status={refund.status} /></td>
                      <td className="break-words px-3 py-3 text-xs">
                        {refund.decision_by ? (
                          <>
                            <span className="font-medium">{refund.decision_by.full_name?.trim() || 'Admin account'}</span>
                            <span className="block capitalize text-slate-500">{refund.decision_by.admin_role ?? 'Owner'}</span>
                          </>
                        ) : refund.status === 'requested' ? (
                          <span className="text-slate-500">Awaiting review</span>
                        ) : (
                          <span className="text-slate-500">Not recorded</span>
                        )}
                      </td>
                      <td className="break-all px-3 py-3 text-xs">{refund.payment_reference ?? '—'}</td>
                      <td className="px-3 py-3">{renderActions(refund)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
