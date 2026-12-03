'use client'

import { useState } from 'react'
import Link from 'next/link'
import { FileText, LoaderCircle } from 'lucide-react'
import { fetchAdminMutation } from '@/lib/admin/admin-toast'

export default function OrderInvoiceButton({
  orderId,
  orderNumber,
  fulfillmentStatus,
}: {
  orderId: string
  orderNumber: string
  fulfillmentStatus: string
}) {
  const [loading, setLoading] = useState(false)
  const [invoice, setInvoice] = useState<{ id: string; number: string } | null>(null)
  const [error, setError] = useState('')
  const eligible = ['confirmed', 'processing', 'shipped', 'delivered'].includes(fulfillmentStatus)

  async function issueInvoice() {
    setLoading(true)
    setError('')
    try {
      const response = await fetchAdminMutation('/api/admin/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order_id: orderId }),
      }, {
        title: 'GST invoice ready',
        description: `The invoice for order #${orderNumber} is ready to open.`,
      })
      const result = await response.json() as { invoice_id?: string; invoice_number?: string; error?: string }
      if (!response.ok || !result.invoice_id || !result.invoice_number) {
        throw new Error(result.error || 'Could not issue the invoice.')
      }
      setInvoice({ id: result.invoice_id, number: result.invoice_number })
    } catch (issueError) {
      setError(issueError instanceof Error ? issueError.message : 'Could not issue the invoice.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="w-full space-y-2 md:w-auto">
      {invoice ? (
        <Link
          href={`/admin/invoices/${invoice.id}`}
          className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#CBD7CE] bg-white px-4 py-2 text-sm font-medium text-[#1F4D3A] hover:bg-[#F3F7F4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52] md:w-auto"
        >
          <FileText aria-hidden="true" size={15} /> Open {invoice.number}
        </Link>
      ) : (
        <button
          type="button"
          onClick={issueInvoice}
          disabled={!eligible || loading}
          className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#CBD7CE] bg-white px-4 py-2 text-sm font-medium text-[#1F4D3A] hover:bg-[#F3F7F4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52] disabled:cursor-not-allowed disabled:opacity-50 md:w-auto"
        >
          {loading ? <LoaderCircle aria-hidden="true" size={15} className="animate-spin" /> : <FileText aria-hidden="true" size={15} />}
          {loading ? 'Issuing invoice…' : eligible ? 'Generate GST invoice' : 'Invoice after confirmation'}
        </button>
      )}
      {error && <p role="alert" className="max-w-sm text-xs text-red-700">{error}</p>}
    </div>
  )
}
