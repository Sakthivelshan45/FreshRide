'use client'

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/client'
import {
  dispatchAdminToast,
  isAdminNotificationSuppressed,
} from '@/lib/admin/admin-toast'
import {
  getNotificationMeta,
  sortNotifications,
  type AdminNotification,
} from '@/lib/admin/notification-meta'

const PAGE_SIZE = 20
const REALTIME_FALLBACK_MS = 1_000
const REALTIME_START_TIMEOUT_MS = 1_000

type NotificationPage = {
  notifications: AdminNotification[]
  unread_count: number
  has_more: boolean
}

function isAdminNotification(value: unknown): value is AdminNotification & { recipient_id: string } {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return (
    typeof record.id === 'number' &&
    typeof record.recipient_id === 'string' &&
    ['new_order', 'new_enquiry', 'low_stock', 'failed_payment', 'refund_request'].includes(String(record.kind)) &&
    typeof record.title === 'string' &&
    typeof record.message === 'string' &&
    (typeof record.href === 'string' || record.href === null) &&
    typeof record.is_read === 'boolean' &&
    typeof record.created_at === 'string'
  )
}

async function fetchNotificationPage(offset: number, signal?: AbortSignal): Promise<NotificationPage> {
  const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(offset) })
  const response = await fetch(`/api/admin/notifications?${params}`, {
    cache: 'no-store',
    signal,
  })
  const result = await response.json() as Partial<NotificationPage> & { error?: string }
  if (
    !response.ok ||
    !Array.isArray(result.notifications) ||
    typeof result.unread_count !== 'number' ||
    typeof result.has_more !== 'boolean'
  ) {
    throw new Error(result.error || 'Could not load notifications.')
  }
  return result as NotificationPage
}

function newestFirst(left: AdminNotification, right: AdminNotification) {
  const leftTime = Date.parse(left.created_at)
  const rightTime = Date.parse(right.created_at)
  return (Number.isNaN(rightTime) ? 0 : rightTime) - (Number.isNaN(leftTime) ? 0 : leftTime)
}

export function useNotifications() {
  const channelId = useId().replace(/:/g, '')
  const [notifications, setNotifications] = useState<AdminNotification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [error, setError] = useState('')
  const unreadCountRef = useRef(0)
  const notificationsRef = useRef<AdminNotification[]>([])
  const notificationIdsRef = useRef(new Set<number>())
  const markingIdsRef = useRef(new Set<number>())
  const nextOffsetRef = useRef(0)
  const initialLoadCompleteRef = useRef(false)

  const updateNotifications = useCallback((next: AdminNotification[]) => {
    const sorted = sortNotifications(next)
    notificationsRef.current = sorted
    notificationIdsRef.current = new Set(sorted.map((notification) => notification.id))
    setNotifications(sorted)
  }, [])

  const updateUnreadCount = useCallback((next: number | ((current: number) => number)) => {
    const value = typeof next === 'function' ? next(unreadCountRef.current) : next
    unreadCountRef.current = value
    setUnreadCount(value)
  }, [])

  const mergeNotifications = useCallback((
    incoming: AdminNotification[],
    nextUnreadCount?: number,
    notifyNew = false,
  ) => {
    const knownIds = notificationIdsRef.current
    const newNotifications = incoming.filter((notification) => !knownIds.has(notification.id))
    const byId = new Map(notificationsRef.current.map((notification) => [notification.id, notification]))
    for (const notification of incoming) byId.set(notification.id, notification)

    updateNotifications(sortNotifications([...byId.values()]))
    let updatedUnreadCount = unreadCountRef.current
    if (nextUnreadCount === undefined) {
      if (newNotifications.length) {
        updatedUnreadCount += newNotifications.filter((notification) => !notification.is_read).length
        updateUnreadCount(updatedUnreadCount)
      }
    } else {
      updatedUnreadCount = nextUnreadCount
      updateUnreadCount(nextUnreadCount)
    }

    if (initialLoadCompleteRef.current && newNotifications.length) {
      nextOffsetRef.current += newNotifications.length
    }

    if (notifyNew && newNotifications.length) {
      const toastable = newNotifications.filter(
        (notification) => !isAdminNotificationSuppressed(notification.kind)
      )
      if (toastable.length) {
        const latest = [...toastable].sort(newestFirst)[0]
        const meta = getNotificationMeta(latest)
        dispatchAdminToast({
          title: meta.title,
          description: meta.detail,
          count: updatedUnreadCount,
        })
      }
    }

    return newNotifications.length
  }, [updateNotifications, updateUnreadCount])

  const refresh = useCallback(async (signal?: AbortSignal) => {
    try {
      const page = await fetchNotificationPage(0, signal)
      if (signal?.aborted) return

      const before = notificationsRef.current
      const pageIds = new Set(page.notifications.map((notification) => notification.id))
      const preservedCount = before.filter((notification) => !pageIds.has(notification.id)).length
      mergeNotifications(page.notifications, page.unread_count, initialLoadCompleteRef.current)
      nextOffsetRef.current = Math.max(
        nextOffsetRef.current,
        page.notifications.length + preservedCount,
      )
      initialLoadCompleteRef.current = true
      setHasMore(page.has_more || preservedCount > 0)
      setError('')
    } catch (loadError) {
      if (signal?.aborted) return
      console.error('Admin notifications load failed:', loadError)
      setError(loadError instanceof Error ? loadError.message : 'Could not load notifications.')
    } finally {
      if (!signal?.aborted) setLoading(false)
    }
  }, [mergeNotifications])

  const refreshLatest = useCallback(async () => {
    try {
      const page = await fetchNotificationPage(0)
      mergeNotifications(page.notifications, page.unread_count, true)
      setHasMore((current) => current || page.has_more)
      setError('')
    } catch (loadError) {
      console.error('Admin notifications refresh failed:', loadError)
      setError(loadError instanceof Error ? loadError.message : 'Could not refresh notifications.')
    }
  }, [mergeNotifications])

  const retry = useCallback(() => {
    setLoading(true)
    void refresh()
  }, [refresh])

  useEffect(() => {
    let active = true
    let pollInterval: number | null = null
    let realtimeStartTimeout: number | null = null
    let channel: RealtimeChannel | null = null
    let realtimeConnected = false
    let pollRequestInFlight = false
    const controller = new AbortController()
    const supabase = createClient()

    const stopPolling = () => {
      if (pollInterval !== null) {
        window.clearInterval(pollInterval)
        pollInterval = null
      }
    }
    const startPolling = () => {
      if (!active || pollInterval !== null) return
      console.info('Admin notification Realtime unavailable; polling every 1 second.')
      void pollLatest()
      pollInterval = window.setInterval(() => void pollLatest(), REALTIME_FALLBACK_MS)
    }
    const pollLatest = async () => {
      if (!active || pollRequestInFlight) return
      pollRequestInFlight = true
      try {
        await refreshLatest()
      } finally {
        pollRequestInFlight = false
      }
    }

    const initialize = async () => {
      void refresh(controller.signal)
      if (!active) return

      try {
        const { data: { user }, error: userError } = await supabase.auth.getUser()
        if (!active) return
        if (userError || !user) {
          if (userError) console.error('Admin notification Realtime auth check failed:', userError)
          startPolling()
          return
        }

        channel = supabase
          .channel(`admin-notifications:${user.id}:${channelId}`)
          .on(
            'postgres_changes',
            {
              event: 'INSERT',
              schema: 'public',
              table: 'admin_notifications',
              filter: `recipient_id=eq.${user.id}`,
            },
            (payload) => {
              if (!active || !isAdminNotification(payload.new)) return
              if (payload.new.recipient_id !== user.id) return
              mergeNotifications([payload.new], undefined, true)
            },
          )
          .subscribe((status) => {
            if (!active) return
            if (status === 'SUBSCRIBED') {
              realtimeConnected = true
              if (realtimeStartTimeout !== null) {
                window.clearTimeout(realtimeStartTimeout)
                realtimeStartTimeout = null
              }
              stopPolling()
              void refreshLatest()
            } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
              startPolling()
            }
          })

        if (!realtimeConnected) {
          realtimeStartTimeout = window.setTimeout(startPolling, REALTIME_START_TIMEOUT_MS)
        }
      } catch (realtimeError) {
        if (!active) return
        console.error('Admin notification Realtime setup failed:', realtimeError)
        startPolling()
      }
    }

    const handleVisible = () => {
      if (document.visibilityState === 'visible') void refreshLatest()
    }
    const handleFocusOrOnline = () => void refreshLatest()

    document.addEventListener('visibilitychange', handleVisible)
    window.addEventListener('focus', handleFocusOrOnline)
    window.addEventListener('online', handleFocusOrOnline)

    void initialize()
    return () => {
      active = false
      controller.abort()
      stopPolling()
      document.removeEventListener('visibilitychange', handleVisible)
      window.removeEventListener('focus', handleFocusOrOnline)
      window.removeEventListener('online', handleFocusOrOnline)
      if (realtimeStartTimeout !== null) window.clearTimeout(realtimeStartTimeout)
      if (channel) void supabase.removeChannel(channel)
    }
  }, [channelId, mergeNotifications, refresh, refreshLatest])

  const loadMore = useCallback(async () => {
    if (!hasMore || loadingMore) return
    setLoadingMore(true)
    setError('')
    const offset = nextOffsetRef.current
    try {
      const page = await fetchNotificationPage(offset)
      mergeNotifications(page.notifications, page.unread_count)
      nextOffsetRef.current = Math.max(nextOffsetRef.current, offset + page.notifications.length)
      setHasMore(page.has_more)
    } catch (loadError) {
      console.error('Admin notifications load more failed:', loadError)
      setError(loadError instanceof Error ? loadError.message : 'Could not load more notifications.')
    } finally {
      setLoadingMore(false)
    }
  }, [hasMore, loadingMore, mergeNotifications])

  const markRead = useCallback(async (notification: AdminNotification) => {
    if (notification.is_read || markingIdsRef.current.has(notification.id)) return
    markingIdsRef.current.add(notification.id)
    try {
      const response = await fetch('/api/admin/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: notification.id }),
      })
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not mark notification as read.')

      updateNotifications(notificationsRef.current.map((item) =>
        item.id === notification.id ? { ...item, is_read: true } : item
      ))
      updateUnreadCount((current) => Math.max(0, current - 1))
      setError('')
    } catch (markError) {
      console.error('Admin notification mark-read failed:', markError)
      setError(markError instanceof Error ? markError.message : 'Could not mark notification as read.')
    } finally {
      markingIdsRef.current.delete(notification.id)
    }
  }, [updateNotifications, updateUnreadCount])

  const markAllRead = useCallback(async () => {
    try {
      const response = await fetch('/api/admin/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mark_all_read: true }),
      })
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not mark notifications as read.')

      updateNotifications(notificationsRef.current.map((item) => ({ ...item, is_read: true })))
      updateUnreadCount(0)
      setError('')
    } catch (markError) {
      console.error('Admin notifications mark-all-read failed:', markError)
      setError(markError instanceof Error ? markError.message : 'Could not mark notifications as read.')
    }
  }, [updateNotifications, updateUnreadCount])

  return {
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
  }
}
