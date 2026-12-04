'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { Bell, ChevronDown, LoaderCircle, Search, X } from 'lucide-react'
import AdminSignOutButton from '@/components/admin/AdminSignOutButton'
import { useAdminRealtimeToast } from '@/components/admin/useAdminRealtimeToast'
import { ADMIN_TOAST_EVENT } from '@/lib/admin/admin-toast'
import type { Database } from '@/types/database'

type SearchResult = {
  id: string
  type: 'order' | 'product' | 'customer'
  title: string
  detail: string
  href: string
}
type AdminNotification = Pick<
  Database['public']['Tables']['admin_notifications']['Row'],
  'id' | 'kind' | 'title' | 'message' | 'href' | 'is_read' | 'created_at'
>

function getPageTitle(pathname: string) {
  if (pathname.startsWith('/admin/settings/store')) return 'Store settings'
  if (pathname.startsWith('/admin/settings/gst')) return 'Business and GST'
  if (pathname.startsWith('/admin/invoices')) return 'Invoices'
  if (pathname.startsWith('/admin/shipping')) return 'Shipping'
  if (pathname.startsWith('/admin/refunds')) return 'Refunds'
  if (pathname.startsWith('/admin/reports')) return 'GST reports'
  if (pathname.startsWith('/admin/coupons')) return 'Coupons'
  if (pathname.startsWith('/admin/users')) return 'Users'
  if (pathname.startsWith('/admin/activity')) return 'Activity log'
  if (pathname.startsWith('/admin/orders')) return 'Orders'
  if (pathname.startsWith('/admin/products')) return 'Products'
  if (pathname.startsWith('/admin/customers')) return 'Customers'
  if (pathname.startsWith('/admin/enquiries')) return 'B2B enquiries'
  if (pathname.startsWith('/admin/payments')) return 'Payments'
  if (pathname.startsWith('/admin/content')) return 'Website content'
  return 'Dashboard'
}

function AdminAvatar({ src, name, size }: { src: string | null; name: string; size: 'small' | 'large' }) {
  const [failedSrc, setFailedSrc] = useState('')
  const showImage = Boolean(src && failedSrc !== src)
  const dimension = size === 'large' ? 'h-12 w-12 text-base' : 'h-7 w-7 text-[11px]'

  return (
    <span aria-hidden="true" className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#1F4D3A] font-semibold text-white ${dimension}`}>
      {showImage && src ? (
        <Image
          src={src}
          alt=""
          fill
          sizes={size === 'large' ? '48px' : '28px'}
          unoptimized
          className="object-cover"
          onError={() => setFailedSrc(src)}
        />
      ) : (
        (name.trim()[0] || 'A').toUpperCase()
      )}
    </span>
  )
}

export default function AdminTopBar({
  adminName,
  adminEmail,
  adminAvatarUrl,
}: {
  adminName: string
  adminEmail: string
  adminAvatarUrl: string | null
}) {
  const pathname = usePathname()
  const [search, setSearch] = useState('')
  const [searchState, setSearchState] = useState<{
    term: string
    results: SearchResult[]
    error: string
    loading: boolean
  }>({ term: '', results: [], error: '', loading: false })
  const [searchOpen, setSearchOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [notifications, setNotifications] = useState<AdminNotification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [notificationsError, setNotificationsError] = useState('')
  const [notificationsLoading, setNotificationsLoading] = useState(true)
  const [profileOpen, setProfileOpen] = useState(false)
  const notificationIdsRef = useRef<Set<AdminNotification['id']> | null>(null)
  const suppressedNotificationKindsRef = useRef(new Map<string, number>())
  const notificationsMenuRef = useRef<HTMLDivElement>(null)
  const { showToast, toast } = useAdminRealtimeToast()
  const searchTerm = search.trim()
  const activeSearchState = searchState.term === searchTerm ? searchState : null
  const results = activeSearchState?.results ?? []
  const searchError = activeSearchState?.error ?? ''
  const searchLoading = searchTerm.length >= 2 && (!activeSearchState || activeSearchState.loading)

  useEffect(() => {
    const term = search.trim()
    if (term.length < 2) return

    const controller = new AbortController()
    const timeout = window.setTimeout(async () => {
      setSearchState({ term, results: [], error: '', loading: true })
      try {
        const response = await fetch(`/api/admin/search?q=${encodeURIComponent(term)}`, {
          cache: 'no-store',
          signal: controller.signal,
        })
        const payload = await response.json() as { results?: SearchResult[]; error?: string }
        if (!response.ok) throw new Error(payload.error || 'Search could not be completed.')
        setSearchState({ term, results: payload.results ?? [], error: '', loading: false })
      } catch (error) {
        if (controller.signal.aborted) return
        setSearchState({
          term,
          results: [],
          error: error instanceof Error ? error.message : 'Search could not be completed.',
          loading: false,
        })
      }
    }, 250)

    return () => {
      window.clearTimeout(timeout)
      controller.abort()
    }
  }, [search])

  useEffect(() => {
    const controller = new AbortController()
    const loadNotifications = async () => {
      try {
        const response = await fetch('/api/admin/notifications', { cache: 'no-store', signal: controller.signal })
        const result = await response.json() as { notifications?: AdminNotification[]; unread_count?: number; error?: string }
        if (!response.ok || !result.notifications || typeof result.unread_count !== 'number') {
          throw new Error(result.error || 'Could not load notifications.')
        }
        const previousIds = notificationIdsRef.current
        if (previousIds) {
          const incoming = result.notifications.filter((notification) => !previousIds.has(notification.id))
          const now = Date.now()
          for (const [kind, expiresAt] of suppressedNotificationKindsRef.current) {
            if (expiresAt <= now) suppressedNotificationKindsRef.current.delete(kind)
          }
          const toastable = incoming.filter((notification) => {
            const expiresAt = suppressedNotificationKindsRef.current.get(notification.kind)
            if (expiresAt === undefined) return true
            return expiresAt <= now
          })
          if (toastable.length) {
            const latest = toastable[0]
            showToast(latest.title, latest.message, result.unread_count)
          }
        }
        notificationIdsRef.current = new Set(result.notifications.map((notification) => notification.id))
        setNotifications(result.notifications)
        setUnreadCount(result.unread_count)
        setNotificationsError('')
      } catch (error) {
        if (!controller.signal.aborted) {
          setNotificationsError(error instanceof Error ? error.message : 'Could not load notifications.')
        }
      } finally {
        if (!controller.signal.aborted) setNotificationsLoading(false)
      }
    }
    void loadNotifications()
    const interval = window.setInterval(() => void loadNotifications(), 15_000)
    return () => {
      controller.abort()
      window.clearInterval(interval)
    }
  }, [showToast])

  useEffect(() => {
    function handleAdminToast(event: Event) {
      if (!(event instanceof CustomEvent)) return
      const detail: unknown = event.detail
      if (typeof detail !== 'object' || detail === null || !('title' in detail) || typeof detail.title !== 'string') return
      const description = 'description' in detail && typeof detail.description === 'string' ? detail.description : undefined
      if ('suppressNotificationKinds' in detail && Array.isArray(detail.suppressNotificationKinds)) {
        for (const kind of detail.suppressNotificationKinds) {
          if (typeof kind === 'string') suppressedNotificationKindsRef.current.set(kind, Date.now() + 30_000)
        }
      }
      showToast(detail.title, description)
    }

    window.addEventListener(ADMIN_TOAST_EVENT, handleAdminToast)
    return () => window.removeEventListener(ADMIN_TOAST_EVENT, handleAdminToast)
  }, [showToast])

  useEffect(() => {
    if (!notificationsOpen) return

    function handlePointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !notificationsMenuRef.current?.contains(event.target)) {
        setNotificationsOpen(false)
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setNotificationsOpen(false)
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [notificationsOpen])

  async function markNotificationRead(notification: AdminNotification) {
    if (notification.is_read) return
    try {
      const response = await fetch('/api/admin/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: notification.id }),
      })
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not mark notification as read.')
      setNotifications((current) => current.map((item) => item.id === notification.id ? { ...item, is_read: true } : item))
      setUnreadCount((current) => Math.max(0, current - 1))
    } catch (error) {
      setNotificationsError(error instanceof Error ? error.message : 'Could not mark notification as read.')
    }
  }

  async function markAllNotificationsRead() {
    try {
      const response = await fetch('/api/admin/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mark_all_read: true }),
      })
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not mark notifications as read.')
      setNotifications((current) => current.map((item) => ({ ...item, is_read: true })))
      setUnreadCount(0)
      setNotificationsError('')
    } catch (error) {
      setNotificationsError(error instanceof Error ? error.message : 'Could not mark notifications as read.')
    }
  }

  return (
    <>
    <header className="sticky top-14 z-30 border-b border-[#E4EAE5] bg-white/90 shadow-[0_1px_12px_rgba(20,50,35,0.025)] backdrop-blur-xl lg:top-0">
      <div className="mx-auto flex min-h-16 max-w-[1480px] flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3 sm:px-6 lg:flex-nowrap lg:px-8">
        <div className="min-w-[7rem] flex-1 lg:flex-none">
          <h1 className="text-sm font-semibold tracking-tight text-[#183628] sm:text-base">{getPageTitle(pathname)}</h1>
          <p className="hidden text-[11px] text-slate-500 sm:block">Butterfly Fresh Ride · Store admin</p>
        </div>

        <div className="relative order-3 w-full min-w-0 lg:order-none lg:ml-auto lg:max-w-md">
          <label htmlFor="admin-global-search" className="sr-only">Search orders, products and customers</label>
          <Search aria-hidden="true" size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            id="admin-global-search"
            type="search"
            value={search}
            onFocus={() => setSearchOpen(true)}
            onChange={(event) => {
              setSearch(event.target.value)
              setSearchOpen(true)
            }}
            placeholder="Search orders, products, customers"
            className="h-10 w-full rounded-lg border border-[#DDE5DE] bg-[#F8FAF8] pl-9 pr-9 text-sm text-[#183628] outline-none transition focus:border-[#2F6B52] focus:bg-white focus:ring-2 focus:ring-[#2F6B52]/15"
          />
          {searchLoading ? (
            <LoaderCircle aria-label="Searching" size={16} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-[#2F6B52]" />
          ) : search ? (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52]"
            >
              <X aria-hidden="true" size={15} />
            </button>
          ) : null}
          {searchOpen && search.trim().length >= 2 && (
            <div className="absolute inset-x-0 top-full z-50 mt-2 max-h-[min(70vh,28rem)] overflow-y-auto rounded-xl border border-[#DDE5DE] bg-white p-2 shadow-xl">
              {searchError ? (
                <p role="alert" className="p-3 text-sm text-rose-700">{searchError}</p>
              ) : searchLoading ? (
                <p className="p-3 text-sm text-slate-500">Searching store records…</p>
              ) : results.length ? (
                <ul className="space-y-1">
                  {results.map((result) => (
                    <li key={`${result.type}-${result.id}`}>
                      <Link
                        href={result.href}
                        onClick={() => setSearchOpen(false)}
                        className="block rounded-lg px-3 py-2.5 transition hover:bg-[#F3F7F4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2F6B52]"
                      >
                        <span className="flex items-center justify-between gap-3">
                          <span className="truncate text-sm font-medium text-[#183628]">{result.title}</span>
                          <span className="shrink-0 rounded-full bg-[#EEF5F0] px-2 py-0.5 text-[10px] font-medium capitalize text-[#1F4D3A]">{result.type}</span>
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-slate-500">{result.detail}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="p-3 text-sm text-slate-500">No matching orders, products or customers.</p>
              )}
            </div>
          )}
        </div>

        <div className="relative ml-auto flex shrink-0 items-center gap-2 lg:ml-0">
          <div ref={notificationsMenuRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setNotificationsOpen((open) => !open)
                setProfileOpen(false)
              }}
              aria-expanded={notificationsOpen}
              aria-label={`Notifications: ${unreadCount} unread`}
              className="relative flex h-10 w-10 items-center justify-center rounded-lg border border-[#DDE5DE] text-slate-600 transition hover:bg-[#F3F7F4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52]"
            >
              <Bell aria-hidden="true" size={18} />
              {unreadCount > 0 && <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-rose-600 px-1 text-center text-[10px] font-semibold leading-5 text-white ring-2 ring-white">{unreadCount > 99 ? '99+' : unreadCount}</span>}
            </button>
            {notificationsOpen && (
              <div className="absolute right-0 top-full z-50 mt-2 w-[min(24rem,calc(100vw-2rem))] rounded-xl border border-[#DDE5DE] bg-white p-4 shadow-xl">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="font-semibold text-[#183628]">Notifications</h2>
                  {unreadCount > 0 && <button type="button" onClick={() => void markAllNotificationsRead()} className="text-xs font-medium text-[#1F4D3A] underline-offset-2 hover:underline">Mark all read</button>}
                </div>
                {notificationsError && <p role="alert" className="mb-2 rounded-md bg-red-50 px-2 py-1.5 text-xs text-red-800">{notificationsError}</p>}
                {notificationsLoading ? <p className="py-4 text-sm text-slate-500">Loading notifications…</p> : notifications.length ? (
                  <ul className="max-h-80 space-y-1 overflow-y-auto">
                    {notifications.map((notification) => (
                      <li key={notification.id}>
                        <Link
                          href={notification.href?.startsWith('/admin') ? notification.href : '/admin'}
                          onClick={() => {
                            void markNotificationRead(notification)
                            setNotificationsOpen(false)
                          }}
                          className={`block rounded-lg px-3 py-2.5 text-sm transition hover:bg-[#F3F7F4] ${notification.is_read ? 'text-slate-600' : 'bg-[#F3F7F4] text-[#183628]'}`}
                        >
                          <span className="flex items-start gap-2">
                            {!notification.is_read && <span aria-label="Unread" className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#2F6B52]" />}
                            <span className="min-w-0">
                              <span className="block font-semibold">{notification.title}</span>
                              <span className="mt-0.5 block text-xs leading-5">{notification.message}</span>
                              <span className="mt-1 block text-[10px] text-slate-500">{new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(notification.created_at))}</span>
                            </span>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : <p className="py-4 text-sm text-slate-500">No notifications yet.</p>}
              </div>
            )}
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setProfileOpen((open) => !open)
                setNotificationsOpen(false)
              }}
              aria-expanded={profileOpen}
              aria-label={`Open admin profile menu for ${adminName}`}
              className="flex h-10 items-center gap-2 rounded-lg border border-[#DDE5DE] px-2.5 text-left transition hover:bg-[#F3F7F4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52] sm:px-3"
            >
              <AdminAvatar src={adminAvatarUrl} name={adminName} size="small" />
              <span className="hidden max-w-32 truncate text-xs font-medium text-[#183628] sm:block">{adminName}</span>
              <ChevronDown aria-hidden="true" size={14} className="hidden text-slate-500 sm:block" />
            </button>
            {profileOpen && (
              <div className="absolute right-0 top-full z-50 mt-2 w-64 rounded-xl border border-[#DDE5DE] bg-white p-3 shadow-xl">
                <div className="flex items-center gap-3 border-b border-[#E8EEE9] px-2 pb-3">
                  <AdminAvatar src={adminAvatarUrl} name={adminName} size="large" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#183628]">{adminName}</p>
                    <p className="mt-0.5 truncate text-xs text-slate-600">{adminEmail}</p>
                    <p className="mt-2 inline-flex rounded-full bg-[#EEF5F0] px-2 py-0.5 text-[10px] font-medium text-[#1F4D3A]">Administrator</p>
                  </div>
                </div>
                <div className="space-y-1 pt-2">
                  <Link
                    href="/account/profile"
                    onClick={() => setProfileOpen(false)}
                    className="flex min-h-10 items-center rounded-lg px-3 text-sm text-slate-700 transition hover:bg-[#F3F7F4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52]"
                  >
                    Profile settings
                  </Link>
                  <AdminSignOutButton variant="profile" />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
      {toast}
    </>
  )
}
