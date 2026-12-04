'use client'

import { useEffect, useRef } from 'react'
import { Bell } from 'lucide-react'
import NotificationPanel from '@/components/admin/notifications/NotificationPanel'
import { useAdminNotifications } from '@/components/admin/notifications/NotificationsProvider'

export default function NotificationBell({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const notificationState = useAdminNotifications()

  useEffect(() => {
    if (!open) return

    function handlePointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        onOpenChange(false)
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onOpenChange(false)
        buttonRef.current?.focus()
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [onOpenChange, open])

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => onOpenChange(!open)}
        aria-expanded={open}
        aria-controls="admin-notifications-panel"
        aria-label={`Notifications: ${notificationState.unreadCount} unread`}
        className="relative flex h-10 w-10 items-center justify-center rounded-lg border border-[#DDE5DE] text-slate-600 transition hover:bg-[#F3F7F4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52]"
      >
        <Bell aria-hidden="true" size={18} />
        {notificationState.unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-red-600 px-1 text-center text-[10px] font-semibold leading-5 text-white ring-2 ring-white">
            {notificationState.unreadCount > 9 ? '9+' : notificationState.unreadCount}
          </span>
        )}
      </button>
      {open && (
        <div
          id="admin-notifications-panel"
          className="fixed left-2 right-2 top-[10.75rem] z-[70] max-h-[calc(100dvh_-_11.5rem)] lg:absolute lg:left-auto lg:right-0 lg:top-full lg:mt-2 lg:w-[380px] lg:max-h-[70vh]"
        >
          <NotificationPanel
            mode="dropdown"
            {...notificationState}
            onClose={() => onOpenChange(false)}
          />
        </div>
      )}
    </div>
  )
}
