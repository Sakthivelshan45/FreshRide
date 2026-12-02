'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { LoaderCircle, X } from 'lucide-react'

type CancelOrderButtonProps = {
  orderId: string
  orderNumber: string
  canCancel: boolean
  paymentMethod: 'razorpay' | 'cod'
}

export default function CancelOrderButton({ orderId, orderNumber, canCancel, paymentMethod }: CancelOrderButtonProps) {
  const [cancelling, setCancelling] = useState(false)
  const [message, setMessage] = useState('')
  const [messageIsError, setMessageIsError] = useState(false)
  const [orderCancelled, setOrderCancelled] = useState(false)
  const [cancellationRequested, setCancellationRequested] = useState(false)
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const router = useRouter()

  async function cancelOrder() {
    if (paymentMethod === 'cod') {
      if (!window.confirm(`Cancel COD order ${orderNumber}?`)) return
    }

    setCancelling(true)
    setMessage('')
    setMessageIsError(false)
    try {
      const response = await fetch(`/api/orders/${orderId}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(paymentMethod === 'razorpay' ? { reason: reason.trim() } : {}),
      })
      const result = await response.json() as { success?: boolean; cancelled?: boolean; error?: string; message?: string }

      if (!response.ok || !result.success) {
        if (result.cancelled) {
          setOrderCancelled(true)
          router.refresh()
        }
        setMessage(result.error || 'Could not cancel this order.')
        setMessageIsError(true)
        return
      }

      if (result.cancelled) setOrderCancelled(true)
      else if (paymentMethod === 'razorpay') setCancellationRequested(true)
      setMessage(result.message || 'Order cancelled.')
      router.refresh()
    } catch {
      setMessage('Could not reach the server. Please try again.')
      setMessageIsError(true)
    } finally {
      setCancelling(false)
    }
  }

  if (!canCancel && !message) return null

  return (
    <div className="mt-4">
      {canCancel && !orderCancelled && paymentMethod === 'cod' && (
        <button
          type="button"
          onClick={cancelOrder}
          disabled={cancelling}
          className="inline-flex items-center gap-2 border border-red-200 px-3 py-2 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <X size={14} />
          {cancelling ? 'Cancelling…' : 'Cancel order'}
        </button>
      )}
      {canCancel && !orderCancelled && !cancellationRequested && paymentMethod === 'razorpay' && (
        open ? (
          <form
            onSubmit={(event) => { event.preventDefault(); void cancelOrder() }}
            className="space-y-3 rounded-lg border border-red-200 bg-red-50/40 p-4"
          >
            <label className="block text-xs font-medium text-navy-dark">
              Reason for cancellation
              <textarea
                required
                minLength={2}
                maxLength={1000}
                rows={3}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                className="mt-1 block w-full rounded-lg border border-silver bg-white p-3 text-sm text-navy-dark outline-none focus:border-red-500 focus:ring-2 focus:ring-red-500/20"
              />
            </label>
            <p className="text-xs text-green-secondary">
              Your request will be reviewed by an admin before the paid order is cancelled.
            </p>
            <div className="flex gap-2">
              <button type="submit" disabled={cancelling} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-red-700 px-4 text-sm font-semibold text-white disabled:opacity-60">
                {cancelling && <LoaderCircle aria-hidden="true" size={15} className="animate-spin" />}
                Submit cancellation request
              </button>
              <button type="button" onClick={() => setOpen(false)} disabled={cancelling} className="min-h-10 rounded-lg border border-silver px-4 text-sm font-medium text-navy-dark">
                Back
              </button>
            </div>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex items-center gap-2 border border-red-200 px-3 py-2 text-xs font-medium text-red-700 transition-colors hover:bg-red-50"
          >
            <X size={14} />
            Request cancellation
          </button>
        )
      )}
      {message && (
        <p role="status" className={`mt-2 text-xs ${messageIsError ? 'text-red-700' : 'text-green-700'}`}>
          {message}
        </p>
      )}
    </div>
  )
}
