import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

const statusStyles: Record<string, string> = {
  new: 'bg-amber-50 text-amber-900 ring-amber-200',
  pending: 'bg-amber-50 text-amber-900 ring-amber-200',
  requested: 'bg-amber-50 text-amber-900 ring-amber-200',
  contacted: 'bg-blue-50 text-blue-900 ring-blue-200',
  confirmed: 'bg-blue-50 text-blue-900 ring-blue-200',
  approved: 'bg-blue-50 text-blue-900 ring-blue-200',
  quoted: 'bg-violet-50 text-violet-900 ring-violet-200',
  processing: 'bg-violet-50 text-violet-900 ring-violet-200',
  shipped: 'bg-indigo-50 text-indigo-900 ring-indigo-200',
  paid: 'bg-green-50 text-green-900 ring-green-200',
  won: 'bg-green-50 text-green-900 ring-green-200',
  delivered: 'bg-green-50 text-green-900 ring-green-200',
  refunded: 'bg-slate-100 text-slate-800 ring-slate-200',
  cancelled: 'bg-red-50 text-red-900 ring-red-200',
  rejected: 'bg-red-50 text-red-900 ring-red-200',
  failed: 'bg-red-50 text-red-900 ring-red-200',
  lost: 'bg-slate-100 text-slate-800 ring-slate-200',
  issued: 'bg-green-50 text-green-900 ring-green-200',
}

export function StatCard({
  label,
  value,
  description,
  icon: Icon,
  footer,
}: {
  label: string
  value: string
  description: string
  icon: LucideIcon
  footer?: ReactNode
}) {
  return (
    <article className="rounded-xl border border-[#E2E9E4] bg-white p-4 shadow-[0_1px_2px_rgba(20,50,35,0.04)] sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-slate-600">{label}</p>
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#EEF5F0] text-[#1F4D3A]">
          <Icon aria-hidden="true" size={18} />
        </span>
      </div>
      <p className="mt-4 text-2xl font-semibold tracking-tight text-[#183628] sm:text-3xl">{value}</p>
      <div className="mt-2 min-h-5">{footer ?? <span className="text-xs text-slate-500">{description}</span>}</div>
    </article>
  )
}

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const display = label ?? status.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
  return (
    <span className={`inline-flex w-fit items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${statusStyles[status.toLowerCase()] ?? 'bg-slate-100 text-slate-800 ring-slate-200'}`}>
      {display}
    </span>
  )
}

export function DataTable({
  headers,
  children,
  caption,
}: {
  headers: ReactNode[]
  children: ReactNode
  caption?: string
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-[#E2E9E4] bg-white">
      <table className="w-full min-w-[640px] border-collapse text-left text-sm">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead className="bg-[#F5F8F5] text-xs font-semibold uppercase tracking-wide text-slate-600">
          <tr>{headers.map((header, index) => <th key={index} scope="col" className="px-4 py-3">{header}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-[#E8EEE9]">{children}</tbody>
      </table>
    </div>
  )
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="rounded-xl border border-dashed border-[#CBD7CE] bg-white px-5 py-10 text-center">
      <h2 className="text-base font-semibold text-[#183628]">{title}</h2>
      <p className="mx-auto mt-1 max-w-lg text-sm text-slate-600">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function Skeleton({ className = 'h-4 w-full' }: { className?: string }) {
  return <span aria-hidden="true" className={`block animate-pulse rounded-md bg-slate-200 ${className}`} />
}
