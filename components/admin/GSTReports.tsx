'use client'

import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import { DataTable, EmptyState, Skeleton } from '@/components/admin/AdminPrimitives'
import { formatPrice } from '@/lib/utils/helpers'

type Totals = {
  taxable_value_paise: number
  cgst_paise: number
  sgst_paise: number
  igst_paise: number
  total_tax_paise: number
  total_paise: number
}
type RateRow = Totals & { rate_bps: number }
type HsnRow = Totals & { hsn_code: string; rate_bps: number }
type Report = {
  month: string
  rates: RateRow[]
  hsns: HsnRow[]
  customers: {
    b2b: Totals & { invoice_count: number; credit_note_count: number }
    b2c: Totals & { invoice_count: number; credit_note_count: number }
  }
}

function money(paise: number) {
  return formatPrice(paise / 100)
}

function currentMonth() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(new Date())
  return `${parts.find((part) => part.type === 'year')?.value}-${parts.find((part) => part.type === 'month')?.value}`
}

export default function GSTReports() {
  const [month, setMonth] = useState(currentMonth)
  const [report, setReport] = useState<Report | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    fetch(`/api/admin/reports/gst?month=${encodeURIComponent(month)}`, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (response) => {
        const result = await response.json() as Report & { error?: string }
        if (!response.ok) throw new Error(result.error || 'Could not load GST reports.')
        setReport(result)
      })
      .catch((loadError: unknown) => {
        if (!controller.signal.aborted) {
          setError(loadError instanceof Error ? loadError.message : 'Could not load GST reports.')
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [month])

  const customers = report?.customers
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <label className="text-sm font-medium text-[#183628]">
          Report month
          <input
            type="month"
            value={month}
            onChange={(event) => {
              setLoading(true)
              setError('')
              setMonth(event.target.value)
            }}
            className="mt-1.5 block min-h-11 w-full rounded-lg border border-[#DDE5DE] bg-white px-3 text-sm outline-none focus:border-[#2F6B52] focus:ring-2 focus:ring-[#2F6B52]/15"
          />
        </label>
        <a
          href={`/api/admin/reports/gst?month=${encodeURIComponent(month)}&format=csv`}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[#CBD7CE] px-4 text-sm font-medium text-[#1F4D3A] hover:bg-[#F3F7F4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52]"
        >
          <Download aria-hidden="true" size={16} /> Export accountant CSV
        </a>
      </div>

      <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-950">
        Summary for accountant. Check figures before filing.
      </p>
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {loading ? (
        <div className="space-y-3 rounded-xl border border-[#E2E9E4] bg-white p-4" aria-label="Loading GST report">
          {Array.from({ length: 5 }, (_, index) => <Skeleton key={index} className="h-10 w-full" />)}
        </div>
      ) : error ? null : !report ? (
        <EmptyState title="GST report unavailable" description="The report could not be loaded. Try again after checking your connection." />
      ) : report.rates.length === 0 ? (
        <EmptyState title="No tax documents for this month" description="Issued invoices and credit notes for the selected month will appear here." />
      ) : (
        <>
          <section aria-labelledby="rate-summary-heading" className="space-y-3">
            <h2 id="rate-summary-heading" className="text-lg font-semibold text-[#183628]">Monthly summary by GST rate</h2>
            <DataTable
              caption="Monthly GST summary by rate"
              headers={['Rate', 'Taxable value', 'CGST', 'SGST', 'IGST', 'Total tax', 'Total']}
            >
              {report.rates.map((row) => (
                <tr key={row.rate_bps}>
                  <td className="px-4 py-3 font-medium text-[#183628]">{(row.rate_bps / 100).toFixed(2)}%</td>
                  <td className="whitespace-nowrap px-4 py-3">{money(row.taxable_value_paise)}</td>
                  <td className="whitespace-nowrap px-4 py-3">{money(row.cgst_paise)}</td>
                  <td className="whitespace-nowrap px-4 py-3">{money(row.sgst_paise)}</td>
                  <td className="whitespace-nowrap px-4 py-3">{money(row.igst_paise)}</td>
                  <td className="whitespace-nowrap px-4 py-3 font-medium">{money(row.total_tax_paise)}</td>
                  <td className="whitespace-nowrap px-4 py-3 font-semibold">{money(row.total_paise)}</td>
                </tr>
              ))}
            </DataTable>
          </section>

          <section aria-labelledby="hsn-summary-heading" className="space-y-3">
            <h2 id="hsn-summary-heading" className="text-lg font-semibold text-[#183628]">HSN-wise summary</h2>
            <DataTable
              caption="GST amounts by HSN code"
              headers={['HSN code', 'Rate', 'Taxable value', 'CGST', 'SGST', 'IGST', 'Total tax']}
            >
              {report.hsns.map((row) => (
                <tr key={`${row.hsn_code}-${row.rate_bps}`}>
                  <td className="px-4 py-3 font-medium text-[#183628]">{row.hsn_code}</td>
                  <td className="whitespace-nowrap px-4 py-3">{(row.rate_bps / 100).toFixed(2)}%</td>
                  <td className="whitespace-nowrap px-4 py-3">{money(row.taxable_value_paise)}</td>
                  <td className="whitespace-nowrap px-4 py-3">{money(row.cgst_paise)}</td>
                  <td className="whitespace-nowrap px-4 py-3">{money(row.sgst_paise)}</td>
                  <td className="whitespace-nowrap px-4 py-3">{money(row.igst_paise)}</td>
                  <td className="whitespace-nowrap px-4 py-3 font-medium">{money(row.total_tax_paise)}</td>
                </tr>
              ))}
            </DataTable>
          </section>

          {customers && (
            <section aria-labelledby="buyer-split-heading" className="space-y-3">
              <h2 id="buyer-split-heading" className="text-lg font-semibold text-[#183628]">B2B and B2C split</h2>
              <DataTable
                caption="GST report split by buyer GSTIN"
                headers={['Buyer type', 'Invoices', 'Credit notes', 'Taxable value', 'Total tax', 'Total']}
              >
                <tr>
                  <td className="px-4 py-3 font-medium text-[#183628]">B2B (buyer GSTIN)</td>
                  <td className="px-4 py-3">{customers.b2b.invoice_count}</td>
                  <td className="px-4 py-3">{customers.b2b.credit_note_count}</td>
                  <td className="whitespace-nowrap px-4 py-3">{money(customers.b2b.taxable_value_paise)}</td>
                  <td className="whitespace-nowrap px-4 py-3">{money(customers.b2b.total_tax_paise)}</td>
                  <td className="whitespace-nowrap px-4 py-3 font-semibold">{money(customers.b2b.total_paise)}</td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-medium text-[#183628]">B2C (no buyer GSTIN)</td>
                  <td className="px-4 py-3">{customers.b2c.invoice_count}</td>
                  <td className="px-4 py-3">{customers.b2c.credit_note_count}</td>
                  <td className="whitespace-nowrap px-4 py-3">{money(customers.b2c.taxable_value_paise)}</td>
                  <td className="whitespace-nowrap px-4 py-3">{money(customers.b2c.total_tax_paise)}</td>
                  <td className="whitespace-nowrap px-4 py-3 font-semibold">{money(customers.b2c.total_paise)}</td>
                </tr>
              </DataTable>
            </section>
          )}
        </>
      )}
    </div>
  )
}
