'use client'

import { useEffect, useState } from 'react'

export type PublicStoreContact = {
  email: string | null
  whatsapp_number: string | null
}

let pendingContactRequest: Promise<PublicStoreContact> | null = null

function loadPublicStoreContact() {
  if (!pendingContactRequest) {
    pendingContactRequest = fetch('/api/store/contact', { cache: 'no-store' })
      .then(async (response) => {
        const result = await response.json() as PublicStoreContact & { error?: string }
        if (!response.ok) throw new Error(result.error || 'Could not load store contact details.')
        if (
          (result.email !== null && typeof result.email !== 'string') ||
          (result.whatsapp_number !== null && typeof result.whatsapp_number !== 'string')
        ) {
          throw new Error('Store contact details had an invalid format.')
        }
        return result
      })
      .finally(() => {
        pendingContactRequest = null
      })
  }
  return pendingContactRequest
}

export function usePublicStoreContact() {
  const [contact, setContact] = useState<PublicStoreContact | null>(null)

  useEffect(() => {
    let active = true
    loadPublicStoreContact()
      .then((result) => {
        if (active) setContact(result)
      })
      .catch((error: unknown) => {
        if (active) console.error('Store contact details could not be loaded:', error)
      })

    return () => {
      active = false
    }
  }, [])

  return contact
}
