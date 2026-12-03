'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'

const CONSENT_COOKIE = 'butterfly_cookie_consent'
const CONSENT_STORAGE = 'butterfly_cookie_consent'
const CONSENT_VERSION = '2026-12-03'

type CookiePreferences = {
  necessary: true
  preferences: boolean
  analytics: boolean
  marketing: boolean
}

type StoredConsent = CookiePreferences & {
  version: string
  updatedAt: string
}

const DEFAULT_PREFERENCES: CookiePreferences = {
  necessary: true,
  preferences: false,
  analytics: false,
  marketing: false,
}

function readConsent(): StoredConsent | null {
  try {
    const raw = window.localStorage.getItem(CONSENT_STORAGE)
    if (raw) return JSON.parse(raw) as StoredConsent
  } catch {
    // Fall through to cookie-only consent if localStorage is unavailable.
  }

  const cookie = document.cookie
    .split('; ')
    .find((entry) => entry.startsWith(`${CONSENT_COOKIE}=`))
  if (!cookie) return null

  try {
    return JSON.parse(decodeURIComponent(cookie.split('=').slice(1).join('='))) as StoredConsent
  } catch {
    return null
  }
}

function writeConsent(preferences: CookiePreferences) {
  const consent: StoredConsent = {
    ...preferences,
    version: CONSENT_VERSION,
    updatedAt: new Date().toISOString(),
  }
  const serialized = encodeURIComponent(JSON.stringify(consent))
  const secure = window.location.protocol === 'https:' ? '; Secure' : ''

  document.cookie = `${CONSENT_COOKIE}=${serialized}; Max-Age=${60 * 60 * 24 * 365}; Path=/; SameSite=Lax${secure}`
  window.localStorage.setItem(CONSENT_STORAGE, JSON.stringify(consent))
  window.dispatchEvent(new CustomEvent('butterfly-cookie-consent', { detail: consent }))
}

export default function CookieConsent() {
  const [open, setOpen] = useState(false)
  const [settingsView, setSettingsView] = useState(false)
  const [preferences, setPreferences] = useState<CookiePreferences>(DEFAULT_PREFERENCES)
  const dialogRef = useRef<HTMLDivElement>(null)
  const previouslyFocusedRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    const initialTimer = window.setTimeout(() => {
      const consent = readConsent()
      if (!consent || consent.version !== CONSENT_VERSION) {
        setPreferences(DEFAULT_PREFERENCES)
        setSettingsView(false)
        setOpen(true)
      } else {
        setPreferences({
          necessary: true,
          preferences: consent.preferences,
          analytics: consent.analytics,
          marketing: consent.marketing,
        })
        window.dispatchEvent(new CustomEvent('butterfly-cookie-consent', { detail: consent }))
      }
    }, 0)

    const openSettings = () => {
      previouslyFocusedRef.current = document.activeElement as HTMLElement
      const consent = readConsent()
      setPreferences(
        consent
          ? {
              necessary: true,
              preferences: consent.preferences,
              analytics: consent.analytics,
              marketing: consent.marketing,
            }
          : DEFAULT_PREFERENCES
      )
      setSettingsView(true)
      setOpen(true)
    }

    window.addEventListener('open-cookie-settings', openSettings)
    return () => {
      window.clearTimeout(initialTimer)
      window.removeEventListener('open-cookie-settings', openSettings)
    }
  }, [])

  useEffect(() => {
    if (!open) return

    previouslyFocusedRef.current = previouslyFocusedRef.current || (document.activeElement as HTMLElement)
    const previousBodyOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const dialog = dialogRef.current
    window.setTimeout(() => dialog?.focus(), 0)

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setOpen(false)
        return
      }
      if (event.key !== 'Tab' || !dialog) return

      const elements = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      )
      if (elements.length === 0) return

      const first = elements[0]
      const last = elements[elements.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = previousBodyOverflow
      previouslyFocusedRef.current?.focus()
    }
  }, [open])

  function save(preferencesToSave: CookiePreferences) {
    writeConsent(preferencesToSave)
    setPreferences(preferencesToSave)
    setOpen(false)
  }

  if (!open) return null

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-black/70 p-3 sm:p-5">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cookie-consent-title"
        tabIndex={-1}
        className="my-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-[1150px] overflow-x-hidden overflow-y-auto overscroll-contain rounded-sm bg-white px-5 py-6 text-navy-dark shadow-2xl focus:outline-none sm:max-h-[calc(100dvh-2.5rem)] sm:px-7 sm:py-7 lg:flex lg:min-h-[min(600px,90dvh)] lg:flex-col lg:justify-center"
      >
        <div className="mx-auto mb-6 flex flex-col items-center sm:mb-7">
          <Image
            src="/images/logo1.png"
            alt="Butterfly Fresh Ride"
            width={112}
            height={112}
            priority
            className="h-[88px] w-[88px] object-contain"
          />
          <span className="mt-0.5 text-[10px] font-bold tracking-[0.2em] text-green-primary">
            BUTTERFLY FRESH RIDE
          </span>
          <span className="mt-0.5 text-[9px] tracking-[0.12em] text-green-secondary">
            Designed for comfort. Build for Modern Travel.
          </span>
        </div>

        {!settingsView ? (
          <>
            <h2 id="cookie-consent-title" className="font-sans text-left text-base font-semibold text-navy-dark sm:text-lg">
              Your privacy matters to us
            </h2>
            <p className="mt-1 text-left text-sm leading-6 text-navy-dark sm:text-base sm:leading-7">
              We use <strong>necessary cookies</strong> for the website to function correctly and securely. Depending on your selection, we may also use preference cookies to remember your choices, and analytics or marketing cookies to help us understand site use and improve our services. For further information, please consult our{' '}
              <Link href="/cookie-policy" className="font-medium italic text-green-primary underline">
                cookies policy
              </Link>
              .
            </p>
            <p className="mt-6 text-left text-sm leading-6 text-navy-dark sm:mt-7 sm:text-base sm:leading-7">
              You can accept all cookies, configure them, or reject their use below.
            </p>
            <div className="mt-6 grid grid-cols-1 gap-3 sm:mt-7 md:grid-cols-3 md:gap-5">
              <button
                type="button"
                onClick={() => setSettingsView(true)}
                className="min-h-12 rounded-full bg-[#1A4731] px-4 text-xs font-extrabold tracking-wide text-white transition-colors hover:bg-[#123722] focus:outline-none focus-visible:ring-4 focus-visible:ring-gold-accent/60 sm:min-h-14 sm:text-sm"
              >
                SET MY PREFERENCES
              </button>
              <button
                type="button"
                onClick={() => save(DEFAULT_PREFERENCES)}
                className="min-h-12 rounded-full bg-[#1A4731] px-4 text-xs font-extrabold tracking-wide text-white transition-colors hover:bg-[#123722] focus:outline-none focus-visible:ring-4 focus-visible:ring-gold-accent/60 sm:min-h-14 sm:text-sm"
              >
                REJECT COOKIES
              </button>
              <button
                type="button"
                onClick={() => save({ necessary: true, preferences: true, analytics: true, marketing: true })}
                className="min-h-12 rounded-full bg-[#1A4731] px-4 text-xs font-extrabold tracking-wide text-white transition-colors hover:bg-[#123722] focus:outline-none focus-visible:ring-4 focus-visible:ring-gold-accent/60 sm:min-h-14 sm:text-sm"
              >
                ACCEPT ALL &amp; CONTINUE
              </button>
            </div>
          </>
        ) : (
          <>
            <h2 id="cookie-consent-title" className="font-sans text-left text-xl font-semibold text-green-primary sm:text-2xl">
              Cookie preferences
            </h2>
            <div className="mt-6 divide-y divide-silver border-y border-silver">
              {([
                ['necessary', 'Necessary', 'Required for security, authentication, shopping checkout and core site features.'],
                ['preferences', 'Preferences', 'Remembers choices such as items and coupon details stored in your browser.'],
                ['analytics', 'Analytics', 'Would help us understand website usage and improve performance. No analytics provider is currently installed.'],
                ['marketing', 'Marketing', 'Would support marketing or advertising integrations. No marketing or pixel provider is currently installed.'],
              ] as const).map(([key, label, description]) => (
                <label key={key} className="flex items-center justify-between gap-5 py-4">
                  <span>
                    <span className="block font-semibold text-navy-dark">{label}</span>
                    <span className="mt-1 block text-sm leading-5 text-green-secondary">{description}</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={key === 'necessary' ? true : preferences[key]}
                    disabled={key === 'necessary'}
                    onChange={(event) =>
                      setPreferences((current) => ({ ...current, [key]: event.target.checked }))
                    }
                    className="h-5 w-5 shrink-0 accent-[#1A4731] focus:outline-none focus-visible:ring-4 focus-visible:ring-gold-accent/60"
                  />
                </label>
              ))}
            </div>
            <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => save(preferences)}
                className="min-h-12 rounded-full border-2 border-[#1A4731] bg-white px-5 text-xs font-extrabold tracking-wide text-[#1A4731] transition-colors hover:bg-light-bg focus:outline-none focus-visible:ring-4 focus-visible:ring-gold-accent/60"
              >
                SAVE MY PREFERENCES
              </button>
              <button
                type="button"
                onClick={() => save({ necessary: true, preferences: true, analytics: true, marketing: true })}
                className="min-h-12 rounded-full bg-[#1A4731] px-5 text-xs font-extrabold tracking-wide text-white transition-colors hover:bg-[#123722] focus:outline-none focus-visible:ring-4 focus-visible:ring-gold-accent/60"
              >
                ACCEPT ALL
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
