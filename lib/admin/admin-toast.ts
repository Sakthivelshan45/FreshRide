export const ADMIN_TOAST_EVENT = 'admin:toast'

export type AdminToastMessage = {
  title: string
  description?: string
  suppressNotificationKinds?: string[]
}

export function dispatchAdminToast(message: AdminToastMessage) {
  if (typeof window === 'undefined') return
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
