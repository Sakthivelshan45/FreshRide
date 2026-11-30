import Link from 'next/link'
import { CreditCard, ExternalLink, ReceiptText, Search } from 'lucide-react'
import { formatPrice } from '@/lib/utils/helpers'

export type AdminPaymentRow = {
  id: string
  orderId: string
  orderNumber: string
  customerName: string
  paymentMethod: string
  razorpayOrderId: string | null
  transactionId: string | null
  amount: number
  status: 'pending' | 'paid' | 'failed' | 'refunded'
  createdAt: string
}

const STATUS_FILTERS = [
  { value: 'all', label: 'All transactions' },
  { value: 'paid', label: 'Successful' },
  { value: 'pending', label: 'Pending' },
  { value: 'failed', label: 'Failed' },
  { value: 'refunded', label: 'Refunded' },
] as const

function badgeStyle(status: string) {
  const styles: Record<string, string> = {
    paid: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
    pending: 'bg-amber-50 text-amber-800 ring-amber-200',
    failed: 'bg-rose-50 text-rose-800 ring-rose-200',
    refunded: 'bg-slate-100 text-slate-700 ring-slate-200',
  }
  return styles[status] ?? 'bg-slate-100 text-slate-700 ring-slate-200'
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(value))
}

function pageHref(page: number, status: string, search: string) {
  const params = new URLSearchParams()
  if (status !== 'all') params.set('status', status)
  if (search) params.set('search', search)
  if (page > 1) params.set('page', String(page))
  const query = params.toString()
  return query ? `/admin/payments?${query}` : '/admin/payments'
}

export default function PaymentsTable({
  payments,
  total,
  page,
  pageSize,
  status,
  search,
  statusCounts,
}: {
  payments: AdminPaymentRow[]
  total: number
  page: number
  pageSize: number
  status: string
  search: string
  statusCounts: Record<string, number>
}) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize))

  return (
    <div className="min-w-0 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <div className="mx-auto max-w-[1480px]">
        <div className="mb-6">
          <p className="text-sm font-medium text-[#2F6B52]">Sales &amp; operations</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#183628] sm:text-3xl">Payments &amp; transactions</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Read-only Razorpay payment records. Cash-on-delivery orders are managed from Orders.
          </p>
        </div>

        <section aria-label="Payment status summary" className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
          {STATUS_FILTERS.slice(1).map((filter) => (
            <article key={filter.value} className="rounded-xl border border-[#E2E9E4] bg-white p-4 shadow-[0_1px_2px_rgba(20,50,35,0.04)]">
              <p className="text-xs font-medium text-slate-500">{filter.label} payments</p>
              <p className="mt-2 text-xl font-semibold tabular-nums text-[#183628]">
                {(statusCounts[filter.value] ?? 0).toLocaleString('en-IN')}
              </p>
            </article>
          ))}
        </section>

        <section className="overflow-hidden rounded-xl border border-[#E2E9E4] bg-white shadow-[0_1px_2px_rgba(20,50,35,0.04)]">
          <div className="border-b border-[#E8EEE9] p-4 sm:p-5">
            <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filter payment records by status">
              {STATUS_FILTERS.map((filter) => (
                <Link
                  key={filter.value}
                  href={pageHref(1, filter.value, search)}
                  aria-current={status === filter.value ? 'page' : undefined}
                  className={`inline-flex min-h-9 items-center gap-2 rounded-full px-3 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52] ${
                    status === filter.value
                      ? 'bg-[#E7F0E9] text-[#1F4D3A]'
                      : 'bg-[#F4F7F4] text-slate-600 hover:bg-[#E9F0EA]'
                  }`}
                >
                  {filter.label}
                  <span className="tabular-nums">({filter.value === 'all' ? total : statusCounts[filter.value] ?? 0})</span>
                </Link>
              ))}
            </div>
            <form method="get" className="flex flex-col gap-2 sm:flex-row">
              {status !== 'all' && <input type="hidden" name="status" value={status} />}
              <label className="relative min-w-0 flex-1">
                <Search aria-hidden="true" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <span className="sr-only">Search payment references, order or customer</span>
                <input
                  type="search"
                  name="search"
                  defaultValue={search}
                  placeholder="Search payment ID, order ID, customer or phone"
                  className="h-10 w-full rounded-lg border border-[#D8E2DB] bg-white pl-9 pr-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52]"
                />
              </label>
              <button type="submit" className="h-10 rounded-lg bg-[#1F4D3A] px-4 text-sm font-medium text-white transition hover:bg-[#2F6B52] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52] focus-visible:ring-offset-2">
                Search
              </button>
              {search && <Link href={pageHref(1, status, '')} className="inline-flex h-10 items-center justify-center rounded-lg border border-[#D8E2DB] px-4 text-sm font-medium text-slate-700 hover:bg-[#F4F7F4]">Clear</Link>}
            </form>
          </div>

          {payments.length === 0 ? (
            <div className="flex min-h-64 flex-col items-center justify-center px-6 py-12 text-center">
              {search ? <Search aria-hidden="true" size={26} className="mb-3 text-slate-400" /> : <ReceiptText aria-hidden="true" size={26} className="mb-3 text-slate-400" />}
              <h2 className="font-medium text-[#183628]">{search ? 'No matching payment records' : 'No payment records yet'}</h2>
              <p className="mt-1 text-sm text-slate-500">
                {search ? 'Try another payment reference, order number, customer or phone.' : 'Verified and attempted Razorpay payments will appear here.'}
              </p>
            </div>
          ) : (
            <>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[980px] text-sm">
                  <thead className="bg-[#F5F8F5] text-left text-xs font-medium text-slate-600">
                    <tr>
                      <th scope="col" className="px-5 py-3">Transaction</th>
                      <th scope="col" className="px-5 py-3">Order</th>
                      <th scope="col" className="px-5 py-3">Customer</th>
                      <th scope="col" className="px-5 py-3">Method</th>
                      <th scope="col" className="px-5 py-3">Date</th>
                      <th scope="col" className="px-5 py-3">Status</th>
                      <th scope="col" className="px-5 py-3 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8EEE9]">
                    {payments.map((payment) => (
                      <tr key={payment.id} className="hover:bg-[#F9FBF9]">
                        <td className="max-w-56 px-5 py-3">
                          <p className="truncate font-medium text-[#183628]" title={payment.transactionId || payment.razorpayOrderId || payment.id}>
                            {payment.transactionId || payment.razorpayOrderId || payment.id}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">Razorpay</p>
                        </td>
                        <td className="px-5 py-3">
                          <Link href={`/admin/orders?search=${encodeURIComponent(payment.orderNumber)}`} className="inline-flex items-center gap-1 font-medium text-[#1F4D3A] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52]">
                            {payment.orderNumber}<ExternalLink aria-hidden="true" size={12} />
                          </Link>
                        </td>
                        <td className="max-w-48 truncate px-5 py-3 text-slate-700">{payment.customerName}</td>
                        <td className="px-5 py-3 capitalize text-slate-700">{payment.paymentMethod}</td>
                        <td className="whitespace-nowrap px-5 py-3 text-slate-600">{formatDate(payment.createdAt)}</td>
                        <td className="px-5 py-3">
                          <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium capitalize ring-1 ring-inset ${badgeStyle(payment.status)}`}>{payment.status}</span>
                        </td>
                        <td className="px-5 py-3 text-right font-semibold tabular-nums text-[#183628]">{formatPrice(payment.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="divide-y divide-[#E8EEE9] md:hidden">
                {payments.map((payment) => (
                  <article key={payment.id} className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#183628]">{payment.transactionId || payment.razorpayOrderId || payment.id}</p>
                        <p className="mt-1 truncate text-sm text-slate-700">{payment.customerName} · {payment.orderNumber}</p>
                      </div>
                      <p className="shrink-0 text-sm font-semibold tabular-nums text-[#183628]">{formatPrice(payment.amount)}</p>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                      <span>{formatDate(payment.createdAt)}</span>
                      <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium capitalize ring-1 ring-inset ${badgeStyle(payment.status)}`}>{payment.status}</span>
                    </div>
                    <p className="mt-2 inline-flex items-center gap-1 text-xs capitalize text-slate-500"><CreditCard aria-hidden="true" size={13} /> {payment.paymentMethod}</p>
                  </article>
                ))}
              </div>
            </>
          )}

          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E8EEE9] px-4 py-3 text-xs text-slate-600 sm:px-5">
            <span>
              Showing {total ? (page - 1) * pageSize + 1 : 0}–{Math.min(page * pageSize, total)} of {total} payment records
            </span>
            <div className="flex items-center gap-2">
              <Link
                aria-disabled={page <= 1}
                tabIndex={page <= 1 ? -1 : undefined}
                href={pageHref(page - 1, status, search)}
                className={`rounded-md border border-[#D8E2DB] px-3 py-1.5 font-medium text-[#183628] ${page <= 1 ? 'pointer-events-none opacity-40' : 'hover:bg-[#F4F7F4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52]'}`}
              >
                Previous
              </Link>
              <span className="tabular-nums">Page {page} of {pageCount}</span>
              <Link
                aria-disabled={page >= pageCount}
                tabIndex={page >= pageCount ? -1 : undefined}
                href={pageHref(page + 1, status, search)}
                className={`rounded-md border border-[#D8E2DB] px-3 py-1.5 font-medium text-[#183628] ${page >= pageCount ? 'pointer-events-none opacity-40' : 'hover:bg-[#F4F7F4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52]'}`}
              >
                Next
              </Link>
            </div>
          </footer>
        </section>
      </div>
    </div>
  )
}
