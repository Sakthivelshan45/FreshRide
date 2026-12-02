'use client'

import { usePublicStoreContact } from '@/components/layout/usePublicStoreContact'

type Props = Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & {
  fallbackEmail: string
}

export function StoreEmailAddress({
  fallbackEmail,
  className,
}: {
  fallbackEmail: string
  className?: string
}) {
  const contact = usePublicStoreContact()
  return <span className={className}>{contact?.email || fallbackEmail}</span>
}

export default function StoreEmailLink({ fallbackEmail, children, ...anchorProps }: Props) {
  const contact = usePublicStoreContact()
  const email = contact?.email || fallbackEmail

  return (
    <a {...anchorProps} href={`mailto:${email}`}>
      {children}
    </a>
  )
}
