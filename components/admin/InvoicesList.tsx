'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Download, Search } from 'lucide-react'
import { DataTable, EmptyState, Skeleton, StatusBadge } from '@/components/admin/AdminPrimitives'
import { formatPrice } from '@/lib/utils/helpers'
import type { Database, Json } from '@/types/database'

type Invoice = Database['public']['Tables']['invoices']['Row']

function snapshotText(snapshot: Json, key: string) {
  if (typeof snapshot !== 'object' || snapshot === null || Array.isArray(snapshot)) return ''
  const value = snapshot[key]
  return typeof value === 'string' ? value : ''
}

export default function InvoicesList() {
  const [query, setQuery] = useState('')
  const [month, setMonth] = useState('')
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    const timeout = window.setTimeout(async () => {
      setLoading(true)
      setError('')
      const params = new URLSearchParams()
      if (query.trim()) params.set('q', query.trim())
      if (month) params.set('month', month)
      try {
        const response = await fetch(`/api/admin/invoices?${params}`, {
          cache: 'no-store',
          signal: controller.signal,
        })
        const result = await response.json() as { invoices?: Invoice[]; error?: string }
        if (!response.ok || !result.invoices) throw new Error(result.error || 'Could not load invoices.')
        setInvoices(result.invoices)
      } catch (loadError) {
        if (controller.signal.aborted) return
        setError(loadError instanceof Error ? loadError.message : 'Could not load invoices.')
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }, 200)

    return () => {
      window.clearTimeout(timeout)
      controller.abort()
    }
  }, [query, month])

  const exportParams = new URLSearchParams()
  if (query.trim()) exportParams.set('q', query.trim())
  if (month) exportParams.set('month', month)

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="min-w-0 flex-1 text-sm font-medium text-[#183628]">
          Search invoices
          <span className="relative mt-1.5 block">
            <Search aria-hidden="true" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="min-h-11 w-full rounded-lg border border-[#DDE5DE] bg-white pl-9 pr-3 text-sm outline-none focus:border-[#2F6B52] focus:ring-2 focus:ring-[#2F6B52]/15"
              placeholder="Invoice number, customer, business or order"
            />
          </span>
        </label>
        <label className="text-sm font-medium text-[#183628]">
          Month
          <input
            type="month"
            value={month}
            onChange={(event) => setMonth(event.target.value)}
            className="mt-1.5 block min-h-11 w-full rounded-lg border border-[#DDE5DE] bg-white px-3 text-sm outline-none focus:border-[#2F6B52] focus:ring-2 focus:ring-[#2F6B52]/15"
          />
        </label>
        <a
          href={`/api/admin/invoices/export${exportParams.size ? `?${exportParams}` : ''}`}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[#CBD7CE] px-4 text-sm font-medium text-[#1F4D3A] hover:bg-[#F3F7F4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52]"
        >
          <Download aria-hidden="true" size={16} /> Export CSV
        </a>
      </div>

      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {loading ? (
        <div className="space-y-3 rounded-xl border border-[#E2E9E4] bg-white p-4" aria-label="Loading invoices">
          {Array.from({ length: 5 }, (_, index) => <Skeleton key={index} className="h-10 w-full" />)}
        </div>
      ) : invoices.length === 0 ? (
        <EmptyState title="No invoices found" description="Invoices issued for confirmed orders will appear here." />
      ) : (
        <DataTable
          caption="GST invoices"
          headers={['Invoice number', 'Date', 'Order', 'Customer', 'Taxable value', 'Total', 'Status']}
        >
          {invoices.map((invoice) => {
            const customer = snapshotText(invoice.buyer_snapshot, 'business_name') || snapshotText(invoice.buyer_snapshot, 'name') || 'Customer'
            const orderNumber = snapshotText(invoice.buyer_snapshot, 'order_number') || '—'
            return (
              <tr key={invoice.id} className="text-[#183628]">
                <td className="px-4 py-3 font-medium">
                  <Link href={`/admin/invoices/${invoice.id}`} className="text-[#1F4D3A] underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52]">
                    {invoice.invoice_number}
                  </Link>
                </td>
                <td className="whitespace-nowrap px-4 py-3">{new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }).format(new Date(invoice.issued_at))}</td>
                <td className="px-4 py-3">{orderNumber}</td>
                <td className="max-w-48 truncate px-4 py-3">{customer}</td>
                <td className="whitespace-nowrap px-4 py-3">{formatPrice(invoice.taxable_value_paise / 100)}</td>
                <td className="whitespace-nowrap px-4 py-3 font-semibold">{formatPrice(invoice.total_paise / 100)}</td>
                <td className="px-4 py-3"><StatusBadge status="issued" label="Issued" /></td>
              </tr>
            )
          })}
        </DataTable>
      )}
    </div>
  )
}
