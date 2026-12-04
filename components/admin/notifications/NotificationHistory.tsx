'use client'

import NotificationPanel from '@/components/admin/notifications/NotificationPanel'
import { useAdminNotifications } from '@/components/admin/notifications/NotificationsProvider'

export default function NotificationHistory() {
  const notificationState = useAdminNotifications()
  return <NotificationPanel mode="history" {...notificationState} />
}
