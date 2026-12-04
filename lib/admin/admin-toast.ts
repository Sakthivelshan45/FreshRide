export const ADMIN_TOAST_EVENT = 'admin:toast'

export type AdminToastMessage = {
  title: string
  description?: string
  count?: number
  suppressNotificationKinds?: string[]
}

const suppressedNotificationKinds = new Map<string, number>()

export function isAdminNotificationSuppressed(kind: string) {
  const expiresAt = suppressedNotificationKinds.get(kind)
  if (expiresAt === undefined) return false
  if (expiresAt <= Date.now()) {
    suppressedNotificationKinds.delete(kind)
    return false
  }
  return true
}

export function dispatchAdminToast(message: AdminToastMessage) {
  if (typeof window === 'undefined') return
  for (const kind of message.suppressNotificationKinds ?? []) {
    suppressedNotificationKinds.set(kind, Date.now() + 30_000)
  }
  window.dispatchEvent(new CustomEvent<AdminToastMessage>(ADMIN_TOAST_EVENT, { detail: message }))
}

export async function fetchAdminMutation(
  input: RequestInfo | URL,
  init: RequestInit,
  message: AdminToastMessage
) {
  const response = await fetch(input, init)
  if (response.ok) {
    dispatchAdminToast(message)
  }
  return response
}
