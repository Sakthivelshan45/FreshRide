import Link from 'next/link'
import { CheckCircle2, CircleX, Clock3, CreditCard, ExternalLink, ReceiptText, RotateCcw, Search } from 'lucide-react'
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

const ALL_FILTER = { value: 'all', label: 'All transactions' } as const

const STATUS_FILTERS = [
  { value: 'paid', label: 'Successful' },
  { value: 'pending', label: 'Pending' },
  { value: 'failed', label: 'Failed' },
  { value: 'refunded', label: 'Refunded' },
] as const

const STATUS_PRESENTATION = {
  paid: {
    Icon: CheckCircle2,
    card: 'border-emerald-200 bg-gradient-to-br from-white to-emerald-50',
    icon: 'bg-emerald-100 text-emerald-700',
    count: 'text-emerald-800',
    filter: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    activeFilter: 'bg-emerald-700 text-white',
  },
  pending: {
    Icon: Clock3,
    card: 'border-amber-200 bg-gradient-to-br from-white to-amber-50',
    icon: 'bg-amber-100 text-amber-700',
    count: 'text-amber-800',
    filter: 'border-amber-200 bg-amber-50 text-amber-800',
    activeFilter: 'bg-amber-600 text-white',
  },
  failed: {
    Icon: CircleX,
    card: 'border-rose-200 bg-gradient-to-br from-white to-rose-50',
    icon: 'bg-rose-100 text-rose-700',
    count: 'text-rose-800',
    filter: 'border-rose-200 bg-rose-50 text-rose-800',
    activeFilter: 'bg-rose-700 text-white',
  },
  refunded: {
    Icon: RotateCcw,
    card: 'border-violet-200 bg-gradient-to-br from-white to-violet-50',
    icon: 'bg-violet-100 text-violet-700',
    count: 'text-violet-800',
    filter: 'border-violet-200 bg-violet-50 text-violet-800',
    activeFilter: 'bg-violet-700 text-white',
  },
} as const

function badgeStyle(status: string) {
  const styles: Record<string, string> = {
    paid: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
    pending: 'bg-amber-50 text-amber-800 ring-amber-200',
    failed: 'bg-rose-50 text-rose-800 ring-rose-200',
    refunded: 'bg-violet-50 text-violet-800 ring-violet-200',
  }
  return styles[status] ?? 'bg-slate-100 text-slate-700 ring-slate-200'
}

function mobileStatusBorder(status: AdminPaymentRow['status']) {
  const styles: Record<AdminPaymentRow['status'], string> = {
    paid: 'border-emerald-400',
    pending: 'border-amber-400',
    failed: 'border-rose-400',
    refunded: 'border-violet-400',
  }
  return styles[status]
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
        <div className="relative mb-6 overflow-hidden rounded-2xl border border-[#D8E8DC] bg-gradient-to-r from-[#EAF4EC] via-white to-[#FFF7E9] p-5 sm:p-7">
          <div className="relative z-10 flex items-center justify-between gap-5">
            <div>
              <p className="text-sm font-semibold text-[#2F6B52]">Sales &amp; operations</p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#183628] sm:text-3xl">Payments &amp; transactions</h1>
              <p className="mt-1 max-w-2xl text-sm text-slate-600">
                Read-only Razorpay payment records. Cash-on-delivery orders are managed from Orders.
              </p>
            </div>
            <div aria-hidden="true" className="hidden h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/80 text-[#2F6B52] shadow-sm ring-1 ring-[#D8E8DC] sm:flex">
              <CreditCard size={26} strokeWidth={1.8} />
            </div>
          </div>
          <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-16 z-0 h-44 w-44 rounded-full bg-emerald-100/60 blur-2xl" />
        </div>

        <section aria-label="Payment status summary" className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
          {STATUS_FILTERS.map((filter) => {
            const presentation = STATUS_PRESENTATION[filter.value]
            const Icon = presentation.Icon
            return (
              <article key={filter.value} className={`rounded-xl border p-4 shadow-[0_1px_2px_rgba(20,50,35,0.05)] transition-shadow hover:shadow-md ${presentation.card}`}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-slate-600">{filter.label} payments</p>
                    <p className={`mt-2 text-xl font-bold tabular-nums ${presentation.count}`}>
                      {(statusCounts[filter.value] ?? 0).toLocaleString('en-IN')}
                    </p>
                  </div>
                  <span className={`inline-flex h-9 w-9 items-center justify-center rounded-xl ${presentation.icon}`}>
                    <Icon aria-hidden="true" size={18} />
                  </span>
                </div>
              </article>
            )
          })}
        </section>

        <section className="overflow-hidden rounded-xl border border-[#E2E9E4] bg-white shadow-[0_1px_2px_rgba(20,50,35,0.04)]">
          <div className="border-b border-[#E8EEE9] bg-[#FCFDFC] p-4 sm:p-5">
            <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filter payment records by status">
              {[ALL_FILTER, ...STATUS_FILTERS].map((filter) => {
                const presentation = filter.value === 'all' ? undefined : STATUS_PRESENTATION[filter.value]
                const filterClass = status === filter.value
                  ? presentation?.activeFilter ?? 'bg-[#1F4D3A] text-white'
                  : presentation?.filter ?? 'border border-[#D8E8DC] bg-[#F0F6F1] text-[#315D45] hover:bg-[#E5F0E7]'
                return (
                  <Link
                    key={filter.value}
                    href={pageHref(1, filter.value, search)}
                    aria-current={status === filter.value ? 'page' : undefined}
                    className={`inline-flex min-h-9 items-center gap-2 rounded-full border border-transparent px-3 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52] ${filterClass}`}
                  >
                    {filter.label}
                    <span className="tabular-nums">({filter.value === 'all' ? total : statusCounts[filter.value] ?? 0})</span>
                  </Link>
                )
              })}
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
                  <thead className="bg-[#EFF5F0] text-left text-xs font-semibold text-slate-600">
                    <tr>
                      <th scope="col" className="w-12 px-3 py-3 text-right">#</th>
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
                    {payments.map((payment, index) => (
                      <tr key={payment.id} className="transition-colors even:bg-[#FCFDFC] hover:bg-[#F1F7F2]">
                        <td className="px-3 py-3 text-right text-xs tabular-nums text-slate-500">{(page - 1) * pageSize + index + 1}</td>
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
                {payments.map((payment, index) => (
                  <article key={payment.id} className={`border-l-4 bg-white p-4 ${mobileStatusBorder(payment.status)}`}>
                    <p className="mb-2 text-[11px] font-medium tabular-nums text-slate-500">Record {(page - 1) * pageSize + index + 1} of {total}</p>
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
