'use client'

import Link from 'next/link'
import {
  CreditCard,
  MessageSquareText,
  Package,
  RotateCcw,
  ShoppingBag,
} from 'lucide-react'
import {
  formatNotificationDate,
  formatNotificationTime,
  getNotificationMeta,
  type AdminNotification,
  type NotificationCategory,
} from '@/lib/admin/notification-meta'

const categoryStyles: Record<NotificationCategory, { icon: typeof ShoppingBag; color: string }> = {
  order: { icon: ShoppingBag, color: 'bg-blue-50 text-blue-700' },
  enquiry: { icon: MessageSquareText, color: 'bg-violet-50 text-violet-700' },
  stock: { icon: Package, color: 'bg-amber-50 text-amber-800' },
  payment: { icon: CreditCard, color: 'bg-rose-50 text-rose-700' },
  refund: { icon: RotateCcw, color: 'bg-red-50 text-red-700' },
}

export default function NotificationItem({
  notification,
  onMarkRead,
  onNavigate,
}: {
  notification: AdminNotification
  onMarkRead: (notification: AdminNotification) => void
  onNavigate?: () => void
}) {
  const meta = getNotificationMeta(notification)
  const { icon: Icon, color } = categoryStyles[meta.category]
  const critical = meta.severity === 'critical'
  const warning = meta.severity === 'warning'
  const borderColor = critical
    ? 'border-l-red-600'
    : warning
      ? 'border-l-amber-500'
      : 'border-l-transparent'

  return (
    <Link
      href={meta.href}
      data-notification-link
      aria-label={`${meta.title}. ${meta.detail}. ${notification.is_read ? 'Read' : 'Unread'}.`}
      onClick={() => {
        onMarkRead(notification)
        onNavigate?.()
      }}
      className={`group block border-b border-l-2 border-b-[#E9EFEA] px-3 py-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2F6B52] ${borderColor} ${
        notification.is_read ? 'bg-white text-slate-600' : 'bg-[#F4F8F5] text-[#183628]'
      } hover:bg-[#EDF5EF]`}
    >
      <span className="flex min-w-0 items-start gap-3">
        <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${color}`}>
          <Icon aria-hidden="true" size={16} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-1.5">
            {!notification.is_read && <span aria-label="Unread" className="h-2 w-2 shrink-0 rounded-full bg-[#2F6B52]" />}
            <span className={`min-w-0 flex-1 truncate text-sm ${notification.is_read ? 'font-medium' : 'font-semibold'}`}>
              {meta.title}
            </span>
            {critical && (
              <span className="shrink-0 rounded-full bg-red-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-red-800">
                Urgent
              </span>
            )}
            <time
              dateTime={notification.created_at}
              title={formatNotificationDate(notification.created_at)}
              className="ml-1 shrink-0 text-[10px] text-slate-500"
            >
              {formatNotificationTime(notification.created_at)}
            </time>
          </span>
          <span className="mt-1 block truncate text-xs leading-5 text-slate-600">{meta.detail}</span>
        </span>
      </span>
    </Link>
  )
}
