'use client'

import { business } from '@/src/config/business'
import { usePublicStoreContact } from '@/components/layout/usePublicStoreContact'

type Props = Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & {
  message?: string
}

export default function StoreWhatsAppLink({ message, children, ...anchorProps }: Props) {
  const contact = usePublicStoreContact()
  const whatsappNumber = contact?.whatsapp_number || business.whatsappNumber

  const href = `https://wa.me/${whatsappNumber}${message ? `?text=${encodeURIComponent(message)}` : ''}`

  return (
    <a {...anchorProps} href={href}>
      {children}
    </a>
  )
}
