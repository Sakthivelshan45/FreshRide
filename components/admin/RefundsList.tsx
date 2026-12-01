'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Check, LoaderCircle, X } from 'lucide-react'
import { DataTable, EmptyState, Skeleton, StatusBadge } from '@/components/admin/AdminPrimitives'
import { formatPrice } from '@/lib/utils/helpers'
import type { Database } from '@/types/database'

type Refund = Database['public']['Tables']['refunds']['Row'] & {
  order: { id: string; order_number: string; customer_name: string; customer_email: string } | null
  credit_note: { id: string; credit_note_number: string } | null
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

  async function updateRefund(refund: Refund, nextStatus: 'approved' | 'refunded' | 'rejected') {
    if (nextStatus === 'refunded' && !window.confirm('Confirm that you have completed the payment refund. This will issue an immutable credit note.')) return
    setUpdating(refund.id)
    setError('')
    try {
      const response = await fetch('/api/admin/refunds', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refund_id: refund.id, status: nextStatus }),
      })
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not update this refund.')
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
        <EmptyState title="No refund requests" description="Refund requests for invoiced orders will appear here." />
      ) : (
        <DataTable caption="Refund requests" headers={['Order', 'Customer', 'Amount', 'Reason', 'Date', 'Status', 'Actions']}>
          {refunds.map((refund) => (
            <tr key={refund.id} className="text-[#183628]">
              <td className="whitespace-nowrap px-4 py-3 font-medium">#{refund.order?.order_number ?? 'Unknown'}</td>
              <td className="max-w-48 truncate px-4 py-3">{refund.order?.customer_name ?? 'Customer unavailable'}</td>
              <td className="whitespace-nowrap px-4 py-3 font-semibold">{formatPrice(refund.amount_paise / 100)}</td>
              <td className="max-w-64 px-4 py-3">{refund.reason}</td>
              <td className="whitespace-nowrap px-4 py-3">{new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }).format(new Date(refund.created_at))}</td>
              <td className="px-4 py-3"><StatusBadge status={refund.status} /></td>
              <td className="px-4 py-3">
                <div className="flex min-w-32 flex-wrap items-center gap-2">
                  {refund.status === 'requested' && (
                    <>
                      <button type="button" onClick={() => updateRefund(refund, 'approved')} disabled={updating === refund.id} className="inline-flex min-h-9 items-center gap-1 rounded-md bg-emerald-50 px-2.5 text-xs font-medium text-emerald-900 hover:bg-emerald-100 disabled:opacity-50"><Check size={14} aria-hidden="true" /> Approve</button>
                      <button type="button" onClick={() => updateRefund(refund, 'rejected')} disabled={updating === refund.id} className="inline-flex min-h-9 items-center gap-1 rounded-md bg-red-50 px-2.5 text-xs font-medium text-red-900 hover:bg-red-100 disabled:opacity-50"><X size={14} aria-hidden="true" /> Reject</button>
                    </>
                  )}
                  {refund.status === 'approved' && (
                    <button type="button" onClick={() => updateRefund(refund, 'refunded')} disabled={updating === refund.id} className="inline-flex min-h-9 items-center gap-1 rounded-md bg-[#EEF5F0] px-2.5 text-xs font-medium text-[#1F4D3A] hover:bg-[#e2eee5] disabled:opacity-50">
                      {updating === refund.id && <LoaderCircle aria-hidden="true" size={13} className="animate-spin" />} Mark refunded
                    </button>
                  )}
                  {refund.credit_note && owner && (
                    <Link href={`/admin/credit-notes/${refund.credit_note.id}`} className="text-xs font-medium text-[#1F4D3A] underline underline-offset-2">{refund.credit_note.credit_note_number}</Link>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </DataTable>
      )}
    </div>
  )
}
