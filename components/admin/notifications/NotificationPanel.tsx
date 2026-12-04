'use client'

import { useMemo, useState, type KeyboardEvent } from 'react'
import Link from 'next/link'
import { Bell, LoaderCircle } from 'lucide-react'
import NotificationItem from '@/components/admin/notifications/NotificationItem'
import {
  getNotificationMeta,
  isNotificationToday,
  sortNotifications,
  type AdminNotification,
  type NotificationCategory,
} from '@/lib/admin/notification-meta'

type ReadFilter = 'all' | 'unread'
type CategoryFilter = 'all' | NotificationCategory
type PanelMode = 'dropdown' | 'history'

const categoryOptions: { value: CategoryFilter; label: string }[] = [
  { value: 'all', label: 'All categories' },
  { value: 'order', label: 'Orders' },
  { value: 'enquiry', label: 'Enquiries' },
  { value: 'stock', label: 'Stock' },
  { value: 'payment', label: 'Payments' },
  { value: 'refund', label: 'Refunds' },
]

function SkeletonRows() {
  return (
    <div aria-label="Loading notifications" role="status" className="space-y-1 p-2">
      {Array.from({ length: 3 }, (_, index) => (
        <div key={index} className="flex animate-pulse items-start gap-3 rounded-lg px-3 py-3 motion-reduce:animate-none">
          <span className="h-9 w-9 shrink-0 rounded-full bg-slate-100" />
          <span className="min-w-0 flex-1 space-y-2 pt-1">
            <span className="block h-3 w-2/3 rounded bg-slate-100" />
            <span className="block h-3 w-full rounded bg-slate-50" />
          </span>
          <span className="h-2 w-12 rounded bg-slate-50" />
        </div>
      ))}
      <span className="sr-only">Loading notifications…</span>
    </div>
  )
}

export default function NotificationPanel({
  mode,
  notifications,
  unreadCount,
  loading,
  loadingMore,
  hasMore,
  error,
  retry,
  loadMore,
  markRead,
  markAllRead,
  onClose,
}: {
  mode: PanelMode
  notifications: AdminNotification[]
  unreadCount: number
  loading: boolean
  loadingMore: boolean
  hasMore: boolean
  error: string
  retry: () => void
  loadMore: () => void
  markRead: (notification: AdminNotification) => void
  markAllRead: () => void
  onClose?: () => void
}) {
  const [readFilter, setReadFilter] = useState<ReadFilter>('all')
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all')
  const compact = mode === 'dropdown'
  const allTabId = `notification-tab-all-${mode}`
  const unreadTabId = `notification-tab-unread-${mode}`
  const filteredNotifications = useMemo(() => {
    const filtered = notifications.filter((notification) => {
      if (readFilter === 'unread' && notification.is_read) return false
      if (categoryFilter !== 'all' && getNotificationMeta(notification).category !== categoryFilter) return false
      return true
    })
    return sortNotifications(filtered)
  }, [categoryFilter, notifications, readFilter])

  const groups = useMemo(() => {
    const today: AdminNotification[] = []
    const earlier: AdminNotification[] = []
    for (const notification of filteredNotifications) {
      ;(isNotificationToday(notification.created_at) ? today : earlier).push(notification)
    }
    return [
      { title: 'Today', notifications: today },
      { title: 'Earlier', notifications: earlier },
    ].filter((group) => group.notifications.length > 0)
  }, [filteredNotifications])

  function handleListKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    const links = Array.from(
      event.currentTarget.querySelectorAll<HTMLAnchorElement>('[data-notification-link]')
    )
    if (links.length === 0) return
    const activeIndex = links.indexOf(document.activeElement as HTMLAnchorElement)
    const nextIndex = event.key === 'ArrowDown'
      ? (activeIndex + 1) % links.length
      : (activeIndex <= 0 ? links.length - 1 : activeIndex - 1)
    event.preventDefault()
    links[nextIndex].focus()
  }

  const caughtUp = readFilter === 'unread' && unreadCount === 0
  const emptyMessage = caughtUp
    ? 'You’re all caught up.'
    : notifications.length === 0 && !hasMore
      ? 'You’re all caught up.'
      : 'No notifications match these filters.'

  return (
    <section
      aria-label="Admin notifications"
      className={`flex min-h-0 flex-col overflow-hidden border border-[#DDE5DE] bg-white shadow-[0_16px_44px_rgba(20,50,35,0.16)] ${
        compact
          ? 'max-h-[70vh] rounded-xl'
          : 'min-h-[32rem] rounded-2xl shadow-[0_8px_28px_rgba(20,50,35,0.06)]'
      }`}
    >
      <header className="flex items-center justify-between gap-3 border-b border-[#E8EEE9] px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <h2 className={`font-serif text-[#183628] ${compact ? 'text-lg' : 'text-2xl'}`}>Notifications</h2>
          {!compact && <p className="mt-1 text-sm text-slate-500">Updates and actions that need your attention.</p>}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={markAllRead}
              className="min-h-9 rounded-md px-2 text-xs font-semibold text-[#1F4D3A] underline-offset-2 transition hover:bg-[#F3F7F4] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52]"
            >
              Mark all as read
            </button>
          )}
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8EEE9] px-3 py-2 sm:px-4">
        <div role="tablist" aria-label="Notification read status" className="flex items-center gap-1">
          <button
            type="button"
            id={allTabId}
            role="tab"
            aria-selected={readFilter === 'all'}
            aria-controls={`notification-tabpanel-${mode}`}
            onClick={() => setReadFilter('all')}
            className={`min-h-9 rounded-md px-3 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52] ${
              readFilter === 'all' ? 'bg-[#EAF2EC] text-[#183628]' : 'text-slate-500 hover:bg-slate-50 hover:text-[#183628]'
            }`}
          >
            All
          </button>
          <button
            type="button"
            id={unreadTabId}
            role="tab"
            aria-selected={readFilter === 'unread'}
            aria-controls={`notification-tabpanel-${mode}`}
            onClick={() => setReadFilter('unread')}
            className={`min-h-9 rounded-md px-3 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52] ${
              readFilter === 'unread' ? 'bg-[#EAF2EC] text-[#183628]' : 'text-slate-500 hover:bg-slate-50 hover:text-[#183628]'
            }`}
          >
            Unread <span className="ml-1 tabular-nums">({unreadCount})</span>
          </button>
        </div>
        <label className="sr-only" htmlFor={compact ? 'notification-category-filter-dropdown' : 'notification-category-filter-history'}>
          Filter notifications by category
        </label>
        <select
          id={compact ? 'notification-category-filter-dropdown' : 'notification-category-filter-history'}
          value={categoryFilter}
          onChange={(event) => setCategoryFilter(event.target.value as CategoryFilter)}
          className="min-h-9 max-w-[10rem] rounded-md border border-[#DDE5DE] bg-white px-2 text-xs font-medium text-[#183628] outline-none transition focus:border-[#2F6B52] focus:ring-2 focus:ring-[#2F6B52]/15"
        >
          {categoryOptions.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
      </div>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 border-b border-red-100 bg-red-50 px-4 py-2.5 text-xs text-red-800">
          <span className="min-w-0">{error}</span>
          <button
            type="button"
            onClick={retry}
            className="min-h-8 shrink-0 rounded px-2 font-semibold underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700"
          >
            Retry
          </button>
        </div>
      )}

      <div
        id={`notification-tabpanel-${mode}`}
        role="tabpanel"
        aria-labelledby={readFilter === 'all' ? allTabId : unreadTabId}
        onKeyDown={handleListKeyDown}
        className="notification-scrollbar min-h-0 flex-1 overflow-y-auto"
      >
        {loading && notifications.length === 0 ? (
          <SkeletonRows />
        ) : error && notifications.length === 0 ? null : (
          filteredNotifications.length === 0 ? (
            <div className="flex min-h-36 flex-col items-center justify-center px-5 py-8 text-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F3F7F4] text-[#2F6B52]">
                <Bell aria-hidden="true" size={18} />
              </span>
              <p className="mt-3 text-sm font-medium text-[#183628]">{emptyMessage}</p>
              {hasMore && !caughtUp && (
                <>
                  <p className="mt-1 text-xs text-slate-500">Load more to check older notifications.</p>
                  <button
                    type="button"
                    onClick={loadMore}
                    disabled={loadingMore}
                    className="mt-2 inline-flex min-h-9 items-center gap-2 rounded-md px-3 text-xs font-semibold text-[#1F4D3A] transition hover:bg-[#F3F7F4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52] disabled:opacity-60"
                  >
                    {loadingMore && <LoaderCircle aria-hidden="true" size={14} className="animate-spin" />}
                    {loadingMore ? 'Loading…' : 'Load more'}
                  </button>
                </>
              )}
            </div>
          ) : (
            <div>
              {groups.map((group) => (
                <section key={group.title} aria-label={group.title}>
                  <h3 className="sticky top-0 z-10 border-b border-[#E8EEE9] bg-[#F8FAF8]/95 px-4 py-2 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500 backdrop-blur">
                    {group.title}
                  </h3>
                  <ul>
                    {group.notifications.map((notification) => (
                      <li key={notification.id}>
                        <NotificationItem
                          notification={notification}
                          onMarkRead={markRead}
                          onNavigate={onClose}
                        />
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
              {hasMore && (
                <div className="flex justify-center border-t border-[#E8EEE9] p-3">
                  <button
                    type="button"
                    onClick={loadMore}
                    disabled={loadingMore}
                    className="inline-flex min-h-9 items-center gap-2 rounded-md px-3 text-xs font-semibold text-[#1F4D3A] transition hover:bg-[#F3F7F4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52] disabled:opacity-60"
                  >
                    {loadingMore && <LoaderCircle aria-hidden="true" size={14} className="animate-spin" />}
                    {loadingMore ? 'Loading…' : 'Load more'}
                  </button>
                </div>
              )}
            </div>
          )
        )}
      </div>

      {compact && (
        <footer className="border-t border-[#E8EEE9] px-4 py-3 text-center">
          <Link
            href="/admin/notifications"
            onClick={onClose}
            className="inline-flex min-h-8 items-center justify-center text-xs font-semibold text-[#1F4D3A] underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52]"
          >
            View all notifications
          </Link>
        </footer>
      )}
    </section>
  )
}
