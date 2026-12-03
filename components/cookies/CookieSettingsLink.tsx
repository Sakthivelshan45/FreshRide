'use client'

type CookieSettingsLinkProps = {
  className?: string
  children?: React.ReactNode
}

export default function CookieSettingsLink({ className, children = 'Cookie Settings' }: CookieSettingsLinkProps) {
  return (
    <button
      type="button"
      className={className}
      onClick={() => window.dispatchEvent(new Event('open-cookie-settings'))}
    >
      {children}
    </button>
  )
}
