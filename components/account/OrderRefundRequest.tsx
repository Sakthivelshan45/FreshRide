'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { LoaderCircle, RotateCcw } from 'lucide-react'
import { formatPrice } from '@/lib/utils/helpers'

type RefundSummary = {
  id: string
  amount_paise: number
  reason: string
  status: 'requested' | 'approved' | 'refunded' | 'rejected'
  created_at: string
}

const statusLabels: Record<RefundSummary['status'], string> = {
  requested: 'Under review',
  approved: 'Approved — manual payment pending',
  refunded: 'Refund recorded',
  rejected: 'Not approved',
}

export default function OrderRefundRequest({
  orderId,
  orderNumber,
  refunds,
  canRequest,
  windowExpired,
  deliveryDateUnavailable,
}: {
  orderId: string
  orderNumber: string
  refunds: RefundSummary[]
  canRequest: boolean
  windowExpired: boolean
  deliveryDateUnavailable: boolean
}) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const router = useRouter()
  const activeRequest = refunds.some((refund) => refund.status === 'requested' || refund.status === 'approved')

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setSaving(true)
    try {
      const response = await fetch(`/api/orders/${orderId}/refund`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: reason.trim() }),
      })
      const result = await response.json() as { success?: boolean; error?: string }
      if (!response.ok || !result.success) throw new Error(result.error || 'Could not submit the return request.')
      setSubmitted(true)
      setOpen(false)
      router.refresh()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not submit the return request.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mt-4 space-y-3">
      {refunds.length > 0 && (
        <div className="space-y-2" aria-label={`Refund history for order ${orderNumber}`}>
          {refunds.map((refund) => (
            <p key={refund.id} className="text-xs text-green-secondary">
              Return/refund ({formatPrice(refund.amount_paise / 100)}): <span className="font-medium text-navy-dark">{statusLabels[refund.status]}</span>
              {' · '}{new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }).format(new Date(refund.created_at))}
            </p>
          ))}
        </div>
      )}

      {activeRequest && (
        <p className="text-xs text-green-secondary">
          Your request is being handled. Refund payments are processed manually after approval.
        </p>
      )}
      {submitted && (
        <p role="status" className="text-xs text-green-800">
          Return request submitted. Our team will review it and update its status here.
        </p>
      )}
      {canRequest && !activeRequest && !submitted && (
        <>
          {!open ? (
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="inline-flex min-h-10 items-center gap-2 border border-[#CBD7CE] px-3 py-2 text-xs font-medium text-[#1F4D3A] transition-colors hover:bg-[#F3F7F4]"
            >
              <RotateCcw aria-hidden="true" size={14} /> Request return/refund
            </button>
          ) : (
            <form onSubmit={submit} className="space-y-3 rounded-lg border border-silver bg-light-bg p-4">
              <div>
                <h3 className="text-sm font-semibold text-navy-dark">Request a return or refund</h3>
                <p className="mt-1 text-xs leading-5 text-green-secondary">
                  Requests are reviewed under our return policy. Describe the issue; do not send the item back before we provide return instructions.
                </p>
              </div>
              <label className="block text-xs font-medium text-navy-dark">
                What happened?
                <textarea
                  required
                  minLength={2}
                  maxLength={1000}
                  rows={3}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  className="mt-1 block w-full rounded-lg border border-silver bg-white p-3 text-sm text-navy-dark outline-none focus:border-green-primary focus:ring-2 focus:ring-green-primary/20"
                />
              </label>
              {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex min-h-10 items-center gap-2 bg-green-primary px-4 py-2 text-sm font-semibold text-white hover:bg-green-primary/90 disabled:opacity-60"
                >
                  {saving && <LoaderCircle aria-hidden="true" size={15} className="animate-spin" />}
                  Submit request
                </button>
                <button
                  type="button"
                  onClick={() => { setOpen(false); setError('') }}
                  disabled={saving}
                  className="min-h-10 border border-silver px-4 text-sm font-medium text-navy-dark hover:bg-white"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </>
      )}
      {!activeRequest && !canRequest && windowExpired && (
        <p className="text-xs text-green-secondary">The 7-day return window has ended.</p>
      )}
      {!activeRequest && !canRequest && deliveryDateUnavailable && (
        <p className="text-xs text-green-secondary">Contact support to request a return; the delivery date is unavailable.</p>
      )}
    </div>
  )
}
