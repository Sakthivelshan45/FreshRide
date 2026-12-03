'use client'

import { useState } from 'react'
import Link from 'next/link'
import { LoaderCircle, RotateCcw } from 'lucide-react'
import { toPaise } from '@/lib/gst/money'
import { fetchAdminMutation } from '@/lib/admin/admin-toast'

export default function OrderRefundAction({
  orderId,
  orderNumber,
  orderTotal,
}: {
  orderId: string
  orderNumber: string
  orderTotal: number
}) {
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState((orderTotal).toFixed(2))
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [created, setCreated] = useState(false)

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    let amountPaise: number
    try {
      amountPaise = toPaise(amount)
    } catch {
      setError('Enter a valid refund amount with no more than two decimal places.')
      return
    }
    if (amountPaise <= 0) {
      setError('Enter a refund amount greater than zero.')
      return
    }

    setSaving(true)
    try {
      const response = await fetchAdminMutation('/api/admin/refunds', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          order_id: orderId,
          amount_paise: amountPaise,
          reason: reason.trim(),
        }),
      }, {
        title: 'Refund request submitted',
        description: `Refund request for order #${orderNumber} is in the Refunds queue.`,
        suppressNotificationKinds: ['refund_request'],
      })
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not request the refund.')
      setCreated(true)
      setOpen(false)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not request the refund.')
    } finally {
      setSaving(false)
    }
  }

  if (created) {
    return <p role="status" className="text-sm text-green-800">Refund request submitted. <Link href="/admin/refunds" className="font-medium underline">Review it in Refunds</Link>.</p>
  }

  return (
    <div className="w-full space-y-3 md:w-auto">
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#CBD7CE] bg-white px-4 py-2 text-sm font-medium text-[#1F4D3A] hover:bg-[#F3F7F4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52] md:w-auto">
          <RotateCcw aria-hidden="true" size={15} /> Refund
        </button>
      ) : (
        <form onSubmit={submit} className="w-full space-y-3 rounded-xl border border-silver bg-white p-4 md:max-w-xl">
          <h3 className="text-sm font-semibold text-navy-dark">Request a refund</h3>
          <p className="text-xs leading-5 text-slate-600">An issued invoice is required for this admin-created request. After approval, complete the payout outside FreshRide and record its reference in Refunds.</p>
          <label className="block text-xs font-medium text-slate-700">Amount (₹)
            <input type="number" min="0.01" step="0.01" required value={amount} onChange={(event) => setAmount(event.target.value)} className="mt-1 block min-h-10 w-full rounded-lg border border-silver px-3 text-sm text-navy-dark outline-none focus:border-green-primary focus:ring-2 focus:ring-green-primary/20" />
          </label>
          <label className="block text-xs font-medium text-slate-700">Reason
            <textarea required minLength={2} maxLength={1000} rows={3} value={reason} onChange={(event) => setReason(event.target.value)} className="mt-1 block w-full rounded-lg border border-silver p-3 text-sm text-navy-dark outline-none focus:border-green-primary focus:ring-2 focus:ring-green-primary/20" />
          </label>
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={saving} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-green-primary px-4 py-2 text-sm font-semibold text-white hover:bg-green-primary/90 disabled:opacity-60">
              {saving && <LoaderCircle aria-hidden="true" size={15} className="animate-spin" />} Submit request
            </button>
            <button type="button" onClick={() => { setOpen(false); setError('') }} disabled={saving} className="min-h-10 rounded-lg border border-silver px-4 text-sm font-medium text-navy-dark hover:bg-slate-50">Cancel</button>
          </div>
        </form>
      )}
    </div>
  )
}
