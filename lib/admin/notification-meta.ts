import type { Database } from '@/types/database'

export type AdminNotification = Pick<
  Database['public']['Tables']['admin_notifications']['Row'],
  'id' | 'kind' | 'title' | 'message' | 'href' | 'is_read' | 'created_at'
>

export type NotificationCategory = 'order' | 'enquiry' | 'stock' | 'payment' | 'refund'
export type NotificationSeverity = 'critical' | 'warning' | 'normal'

const ORDER_NUMBER_PATTERN = /\bBFR-[A-Z0-9]{8}-[A-Z0-9]{4}\b/i
const AMOUNT_PATTERN = /₹\s?[\d,]+(?:\.\d{1,2})?/

function findCategory(value: string): NotificationCategory | null {
  const text = value.toLowerCase()
  if (text.includes('order')) return 'order'
  if (text.includes('stock')) return 'stock'
  if (text.includes('payment')) return 'payment'
  if (text.includes('refund')) return 'refund'
  if (text.includes('enquiry') || text.includes('contact')) return 'enquiry'
  return null
}

export function getNotificationMeta(notification: AdminNotification) {
  const primaryText = `${notification.kind} ${notification.title}`
  const combinedText = `${primaryText} ${notification.message}`.toLowerCase()
  const category = findCategory(primaryText) ?? findCategory(notification.message) ?? 'order'
  const failedPayment = /failed[\s_-]*payment/.test(combinedText)
  const refundRequest = /refund[\s_-]*request/.test(combinedText)
  const outOfStock = /out[\s_-]*of[\s_-]*stock/.test(combinedText)
  const lowStock = /low[\s_-]*stock/.test(combinedText)
  const severity: NotificationSeverity = failedPayment || refundRequest
    ? 'critical'
    : lowStock || outOfStock
      ? 'warning'
      : 'normal'
  const orderNumber = notification.message.match(ORDER_NUMBER_PATTERN)?.[0] ?? null
  const amount = `${notification.title} ${notification.message}`.match(AMOUNT_PATTERN)?.[0] ?? null

  let title = notification.title
  if (category === 'order') title = `New order${amount ? ` · ${amount}` : ''}`
  if (category === 'enquiry') title = 'New enquiry'
  if (category === 'stock') title = outOfStock ? 'Out of stock' : 'Low stock'
  if (category === 'payment' && failedPayment) title = 'Payment failed'
  if (category === 'refund') title = 'Refund requested'

  const hrefByCategory: Record<NotificationCategory, string> = {
    order: orderNumber
      ? `/admin/orders?search=${encodeURIComponent(orderNumber)}`
      : '/admin/orders',
    enquiry: '/admin/enquiries',
    stock: '/admin/products',
    payment: '/admin/payments',
    refund: '/admin/refunds',
  }

  return {
    category,
    severity,
    title,
    detail: category === 'order' && orderNumber ? orderNumber : notification.message,
    orderNumber,
    amount,
    href: hrefByCategory[category],
  }
}

export function sortNotifications(notifications: AdminNotification[]) {
  return [...notifications].sort((left, right) => {
    const leftCriticalUnread = !left.is_read && getNotificationMeta(left).severity === 'critical'
    const rightCriticalUnread = !right.is_read && getNotificationMeta(right).severity === 'critical'
    if (leftCriticalUnread !== rightCriticalUnread) return leftCriticalUnread ? -1 : 1

    const leftTime = Date.parse(left.created_at)
    const rightTime = Date.parse(right.created_at)
    return (Number.isNaN(rightTime) ? 0 : rightTime) - (Number.isNaN(leftTime) ? 0 : leftTime)
  })
}

export function isNotificationToday(createdAt: string, now = new Date()) {
  const date = new Date(createdAt)
  if (Number.isNaN(date.getTime())) return false
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
  return formatter.format(date) === formatter.format(now)
}

export function formatNotificationTime(createdAt: string, now = Date.now()) {
  const timestamp = Date.parse(createdAt)
  if (Number.isNaN(timestamp)) return '—'
  const minutes = Math.max(0, Math.floor((now - timestamp) / 60_000))
  if (minutes === 0) return 'Just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} hr ago`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days} day${days === 1 ? '' : 's'} ago`
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(timestamp))
}

export function formatNotificationDate(createdAt: string) {
  const date = new Date(createdAt)
  if (Number.isNaN(date.getTime())) return 'Date unavailable'
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(date)
}
