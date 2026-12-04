'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { ShoppingCart, Menu, X, User, Phone } from 'lucide-react'
import { useCartStore } from '@/hooks/useCartStore'
import { createClient } from '@/lib/supabase/client'
import StoreWhatsAppLink from '@/components/layout/StoreWhatsAppLink'
import type { User as SupabaseUser } from '@supabase/supabase-js'

const navLinks = [
  { href: '/', label: 'Home' },
  { href: '/products', label: 'Products' },
  { href: '/shop', label: 'Shop' },
  { href: '/products/fresh-ride-kit', label: 'Fresh Ride Kit' },
  { href: '/business', label: 'Business' },
  { href: '/contact', label: 'Contact' },
]

export default function Navbar() {
  const pathname = usePathname()
  const [scrolled, setScrolled] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [displayName, setDisplayName] = useState<string | null>(null)
  // Derive item count only after mount to avoid hydration mismatch
  // (Zustand persist reads from localStorage which doesn't exist on the server)
  const rawItemCount = useCartStore((s) => s.getItemCount())
  const itemCount = mounted ? rawItemCount : 0

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 60)
    handleScroll()
    window.addEventListener('scroll', handleScroll, { passive: true })
    setMounted(true)

    const supabase = createClient()
    let profileRequest = 0
    const syncUser = async (user?: SupabaseUser | null) => {
      const requestId = ++profileRequest
      if (!user) {
        setDisplayName(null)
        return
      }

      const fallbackName =
        typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : null
      setDisplayName(fallbackName)

      try {
        const { data: profile, error: profileError } = await supabase
          .from('profiles')
          .select('full_name')
          .eq('id', user.id)
          .maybeSingle()
        if (profileError) throw profileError
        if (requestId !== profileRequest) return

        setDisplayName(profile?.full_name || fallbackName)
      } catch (error) {
        console.error('Navigation profile details load failed:', error)
        if (requestId === profileRequest) {
          setDisplayName(fallbackName)
        }
      }
    }

    supabase.auth.getUser().then(({ data }) => syncUser(data.user))
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      syncUser(session?.user)
    })

    return () => {
      window.removeEventListener('scroll', handleScroll)
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    const desktopQuery = window.matchMedia('(min-width: 1024px)')
    const closeOnDesktop = (event: MediaQueryListEvent) => {
      if (event.matches) setMobileOpen(false)
    }
    desktopQuery.addEventListener('change', closeOnDesktop)
    return () => desktopQuery.removeEventListener('change', closeOnDesktop)
  }, [])

  useEffect(() => {
    if (!mobileOpen) return

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [mobileOpen])

  const solidHeader = scrolled || pathname !== '/'
  const isActiveLink = (href: string) => {
    if (href === '/') return pathname === '/'
    if (pathname === href) return true

    const specificLinkIsActive = navLinks.some(
      (link) =>
        link.href !== href &&
        link.href.startsWith(`${href}/`) &&
        (pathname === link.href || pathname.startsWith(`${link.href}/`))
    )

    return !specificLinkIsActive && pathname.startsWith(`${href}/`)
  }

  return (
    <>
      <header
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-500 ${
          solidHeader
            ? 'bg-white/95 backdrop-blur-md shadow-sm border-b border-silver'
            : 'bg-transparent'
        }`}
      >
        {/* Top bar */}
        <div className="bg-green-primary text-white text-xs py-2 px-4 text-center overflow-hidden">
          <span className="hidden sm:inline">🦋 Free shipping on orders above ₹999 &nbsp;|&nbsp; </span>
          <span className="sm:hidden">🦋 Free shipping above ₹999 | </span>
          <StoreWhatsAppLink
            message="Hi, I would like to know more about Butterfly Fresh Ride"
            className="underline hover:text-gold-accent transition-colors"
            target="_blank"
            rel="noopener noreferrer"
            title="WhatsApp for bulk orders"
          >
            WhatsApp for bulk orders
          </StoreWhatsAppLink>
        </div>

        <nav className="container-wide flex items-center justify-between h-14 md:h-16">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-3 group">
            <div className="relative w-10 h-10">
              <Image
                src="/images/logo1.png"
                alt="Butterfly Fresh Ride Logo"
                fill
                sizes="40px"
                className="object-contain"
                priority
              />
            </div>
            <div className="flex flex-col leading-tight">
              <span
                className={`text-sm font-bold tracking-wide transition-colors duration-300 ${
                  solidHeader ? 'text-green-primary' : 'text-white'
                }`}
              >
                BUTTERFLY'S
              </span>
              <span
                className={`text-[10px] tracking-[0.2em] uppercase transition-colors duration-300 ${
                  solidHeader ? 'text-green-secondary' : 'text-green-light'
                }`}
              >
                Fresh Ride
              </span>
            </div>
          </Link>

          {/* Desktop Nav */}
          <ul className="hidden lg:flex items-center gap-8">
            {navLinks.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  aria-current={isActiveLink(link.href) ? 'page' : undefined}
                  className={`border-b-2 py-2 text-sm font-medium tracking-wide transition-colors duration-300 hover:text-green-secondary ${
                    isActiveLink(link.href)
                      ? 'border-green-primary text-green-primary'
                      : `border-transparent ${solidHeader ? 'text-navy-dark' : 'text-white/90'}`
                  }`}
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>

          {/* Right actions */}
          <div className="flex items-center gap-4">
            <a
              href="tel:+916235958246"
              className={`hidden lg:flex items-center gap-1.5 text-sm transition-colors duration-300 ${
                solidHeader ? 'text-navy-dark' : 'text-white/90'
              } hover:text-green-secondary`}
              title="Call us"
            >
              <Phone size={15} />
              <span className="text-xs">+91 62359 58246</span>
            </a>

            <Link
              href="/account"
              className={`hidden lg:flex h-10 items-center rounded-xl px-2 transition-colors duration-300 ${
                solidHeader ? 'text-navy-dark' : 'text-white/90'
              } hover:bg-white/10 hover:text-green-secondary`}
              title="Account"
            >
              <User size={20} />
              {mounted && displayName && (
                <span className="ml-2 text-xs font-medium max-w-24 truncate">
                  Hi, {displayName.split(' ')[0]}
                </span>
              )}
            </Link>

            <Link
              href="/cart"
              className={`group relative flex h-10 w-10 items-center justify-center rounded-xl transition-colors duration-300 ${
                solidHeader ? 'text-navy-dark' : 'text-white/90'
              } hover:bg-white/10 hover:text-green-secondary`}
              title="Cart"
            >
              <ShoppingCart size={22} />
              {mounted && itemCount > 0 && (
                <span className="absolute -top-2 -right-2 bg-gold-accent text-white text-[10px] font-bold w-5 h-5 rounded-full flex items-center justify-center">
                  {itemCount > 9 ? '9+' : itemCount}
                </span>
              )}
            </Link>

            {/* Mobile menu button */}
            <button
              className={`lg:hidden transition-colors duration-300 ${
                scrolled ? 'text-navy-dark' : 'text-white'
              }`}
              onClick={() => setMobileOpen(!mobileOpen)}
              aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileOpen}
              aria-controls="mobile-navigation"
            >
              {mobileOpen ? <X size={24} /> : <Menu size={24} />}
            </button>
          </div>
        </nav>
      </header>

      {/* Mobile Menu Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-[60] lg:hidden">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setMobileOpen(false)}
          />
          <div id="mobile-navigation" className="absolute right-0 top-0 bottom-0 w-72 bg-white flex flex-col shadow-2xl">
            <div className="p-6 border-b border-silver flex justify-between items-center">
              <div className="flex items-center gap-2">
                <div className="relative w-8 h-8">
                  <Image src="/images/logo1.png" alt="Logo" fill sizes="32px" className="object-contain" />
                </div>
                <span className="font-bold text-green-primary">BUTTERFLY</span>
              </div>
              <button onClick={() => setMobileOpen(false)} aria-label="Close menu">
                <X size={20} className="text-navy-dark" />
              </button>
            </div>

            <nav className="flex-1 p-6 space-y-1">
              {navLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileOpen(false)}
                  aria-current={isActiveLink(link.href) ? 'page' : undefined}
                  className={`block border-l-2 py-3 px-4 font-medium text-sm transition-colors ${
                    isActiveLink(link.href)
                      ? 'border-green-primary bg-light-bg text-green-primary'
                      : 'border-transparent text-navy-dark hover:bg-light-bg hover:text-green-primary'
                  }`}
                >
                  {link.label}
                </Link>
              ))}
            </nav>

            <div className="p-6 border-t border-silver space-y-3">
              <Link
                href="/cart"
                onClick={() => setMobileOpen(false)}
                className="btn-primary w-full justify-center text-center"
              >
                <ShoppingCart size={16} />
                Cart {itemCount > 0 && `(${itemCount})`}
              </Link>
              <Link
                href="/account"
                onClick={() => setMobileOpen(false)}
                className="btn-outline w-full justify-center text-center"
              >
                <User size={16} aria-hidden="true" />
                My Account
                {mounted && displayName && ` - Hi, ${displayName.split(' ')[0]}`}
              </Link>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
