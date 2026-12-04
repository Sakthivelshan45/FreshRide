'use client'

import { createContext, useContext, type ReactNode } from 'react'
import { useNotifications } from '@/components/admin/notifications/useNotifications'

type NotificationsState = ReturnType<typeof useNotifications>

const NotificationsContext = createContext<NotificationsState | null>(null)

export function AdminNotificationsProvider({ children }: { children: ReactNode }) {
  const notifications = useNotifications()
  return (
    <NotificationsContext.Provider value={notifications}>
      {children}
    </NotificationsContext.Provider>
  )
}

export function useAdminNotifications() {
  const notifications = useContext(NotificationsContext)
  if (!notifications) throw new Error('Admin notifications must be used within the admin provider.')
  return notifications
}
