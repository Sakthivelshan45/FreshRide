import Image from 'next/image'
import Link from 'next/link'
import {
  BedDouble,
  BusFront,
  Hospital,
  Luggage,
  Mail,
  MapPin,
  Moon,
  Phone,
  Star,
} from 'lucide-react'
import CookieSettingsLink from '@/components/cookies/CookieSettingsLink'
import StoreEmailLink, { StoreEmailAddress } from '@/components/layout/StoreEmailLink'
import StoreWhatsAppLink from '@/components/layout/StoreWhatsAppLink'
import { business } from '@/src/config/business'

const businessStops = [
  { href: '/business?segment=sleeper-bus#enquiry', label: 'Sleeper Bus Operators', Icon: BusFront },
  { href: '/business?segment=hotel-resort#enquiry', label: 'Hotels and Resorts', Icon: BedDouble },
  { href: '/business?segment=hospital-clinic#enquiry', label: 'Hospitals and Clinics', Icon: Hospital },
  { href: '/business?segment=travel-company#enquiry', label: 'Travel Companies', Icon: Luggage },
]

const productLinks = [
  { href: '/products/fresh-ride-kit', label: 'Fresh Ride Kit (3-Piece)' },
  { href: '/products', label: 'All Products' },
  { href: '/shop', label: 'Shop All Packs' },
  { href: '/products/fresh-ride-kit#specifications', label: 'Product Specifications' },
  { href: '/business', label: 'Bulk & Wholesale Orders' },
]

const legalLinks = [
  { href: '/shipping-policy', label: 'Shipping Policy' },
  { href: '/return-policy', label: 'Return, Refund and Cancellation Policy' },
  { href: '/privacy-policy', label: 'Privacy Policy' },
  { href: '/cookie-policy', label: 'Cookie Policy' },
  { href: '/terms-and-conditions', label: 'Terms and Conditions' },
]

const headingClass = 'font-serif text-xl text-white'
const sectionTitleClass = 'mb-6'
const sectionRuleClass = 'mt-3 h-px w-6 bg-gold-accent'
const footerLinkClass =
  'text-sm text-green-light transition-colors duration-150 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-accent focus-visible:ring-offset-2 focus-visible:ring-offset-navy-dark'

const InstagramIcon = () => (
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="h-[18px] w-[18px]"
  >
    <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
    <circle cx="12" cy="12" r="4" />
    <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
  </svg>
)

const FacebookIcon = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className="h-[18px] w-[18px]">
    <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
  </svg>
)

const WhatsAppIcon = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className="h-[18px] w-[18px]">
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.347-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413z" />
  </svg>
)

function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <div className={sectionTitleClass}>
      <h3 className={headingClass}>{children}</h3>
      <div aria-hidden="true" className={sectionRuleClass} />
    </div>
  )
}

export default function Footer() {
  const currentYear = new Date().getFullYear()
  const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(business.registeredAddress)}`
  const focusRingClass =
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-accent focus-visible:ring-offset-2 focus-visible:ring-offset-navy-dark'

  return (
    <footer className="bg-navy-dark text-white">
      <div className="container-wide pt-14 pb-6 sm:pt-16">
        <section aria-labelledby="footer-route-heading" className="border-b border-[#2A3A47] pb-10">
          <div className="flex items-start justify-between gap-6">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-accent">
                BUILT FOR EVERY OVERNIGHT STOP
              </p>
              <h2
                id="footer-route-heading"
                className="mt-3 max-w-3xl font-serif text-2xl leading-tight text-white sm:text-3xl"
              >
                From the sleeper berth to the hospital ward.
              </h2>
            </div>
            <div aria-hidden="true" className="mt-1 flex shrink-0 items-start gap-1 text-gold-accent">
              <Moon size={28} strokeWidth={1.5} />
              <span className="flex flex-col gap-1 pt-0.5">
                <Star size={11} fill="currentColor" strokeWidth={1.5} />
                <Star size={8} fill="currentColor" strokeWidth={1.5} />
              </span>
            </div>
          </div>

          <nav aria-label="Business solutions" className="relative mt-8 md:mt-10">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-5 left-5 top-5 border-l-[1.5px] border-dotted border-green-light/60 md:hidden"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-[12.5%] right-[12.5%] top-5 hidden border-t-[1.5px] border-dotted border-green-light/60 md:block"
            />
            <ul className="relative grid grid-cols-1 gap-4 md:grid-cols-4 md:gap-0">
              {businessStops.map(({ href, label, Icon }) => (
                <li key={label} className="min-w-0">
                  <Link
                    href={href}
                    className={`group flex min-h-10 items-center gap-4 rounded-sm text-left ${focusRingClass} md:min-h-0 md:flex-col md:gap-2 md:text-center`}
                  >
                    <span className="relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-gold-accent bg-[#2A3A47] text-gold-accent transition-colors duration-150 group-hover:bg-gold-accent group-hover:text-navy-dark">
                      <Icon aria-hidden="true" size={19} strokeWidth={1.7} />
                    </span>
                    <span className="text-sm text-white transition-colors duration-150 group-hover:text-gold-accent md:max-w-[12rem]">
                      {label}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </section>

        <section
          aria-label="Footer information"
          className="grid grid-cols-1 items-start gap-y-10 py-10 md:grid-cols-2 md:gap-x-12 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.8fr)_minmax(0,1fr)_minmax(0,1.25fr)] lg:gap-x-10"
        >
          <div className="md:col-span-2 lg:col-span-1">
            <Link
              href="/"
              aria-label="Butterfly Fresh Ride home"
              className={`mb-5 inline-flex items-center gap-3 rounded-sm ${focusRingClass}`}
            >
              <span className="relative h-10 w-10">
                <Image src="/images/logo1.png" alt="" fill sizes="40px" className="object-contain" />
              </span>
              <span>
                <span className="block text-sm font-bold tracking-widest text-white">BUTTERFLY</span>
                <span className="block text-[10px] tracking-[0.2em] text-green-light">FRESH RIDE</span>
              </span>
            </Link>
            <p className="mb-6 max-w-[280px] text-sm leading-relaxed text-green-light">
              Premium disposable travel bedding kits designed for comfort, convenience and hygiene during overnight journeys.
            </p>
            <div className="flex gap-2.5">
              <StoreWhatsAppLink
                target="_blank"
                rel="noopener noreferrer"
                aria-label="WhatsApp"
                title="WhatsApp"
                className={`flex h-9 w-9 items-center justify-center rounded-full border border-green-light/35 text-gold-accent transition-colors duration-150 hover:border-gold-accent ${focusRingClass}`}
              >
                <WhatsAppIcon />
              </StoreWhatsAppLink>
              <a
                href="https://instagram.com/butterflyfreshride"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram"
                className={`flex h-9 w-9 items-center justify-center rounded-full border border-green-light/35 text-gold-accent transition-colors duration-150 hover:border-gold-accent ${focusRingClass}`}
              >
                <InstagramIcon />
              </a>
              <a
                href="https://facebook.com/butterflyfreshride"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Facebook"
                className={`flex h-9 w-9 items-center justify-center rounded-full border border-green-light/35 text-gold-accent transition-colors duration-150 hover:border-gold-accent ${focusRingClass}`}
              >
                <FacebookIcon />
              </a>
            </div>
          </div>

          <nav aria-label="Products">
            <SectionHeading>Products</SectionHeading>
            <ul className="flex flex-col gap-3">
              {productLinks.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className={footerLinkClass}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-label="Business solutions">
            <SectionHeading>Business Solutions</SectionHeading>
            <ul className="flex flex-col gap-3">
              {businessStops.map(({ href, label }) => (
                <li key={href}>
                  <Link href={href} className={footerLinkClass}>
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
            <Link
              href="/business#enquiry"
              className={`mt-6 inline-flex min-h-10 items-center rounded-sm border border-gold-accent px-4 text-[11px] font-semibold uppercase tracking-[0.12em] text-gold-accent transition-colors duration-150 hover:bg-gold-accent hover:text-navy-dark ${focusRingClass}`}
            >
              Request a Quote
            </Link>
          </nav>

          <div>
            <SectionHeading>Contact</SectionHeading>
            <ul className="flex flex-col gap-4 text-sm leading-6 text-green-light">
              <li>
                <a
                  href={mapUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`flex items-start gap-3 rounded-sm transition-colors hover:text-white ${focusRingClass}`}
                >
                  <MapPin aria-hidden="true" size={16} className="mt-1 shrink-0 text-gold-accent" />
                  <span>
                    P2/11, Dakshas Vhridha Apartment, Marudhamalai Rd, IOB Colony, Coimbatore, Tamil Nadu – 641046
                  </span>
                </a>
              </li>
              <li>
                <a
                  href="tel:+916235958246"
                  className={`flex items-start gap-3 rounded-sm transition-colors hover:text-white ${focusRingClass}`}
                >
                  <Phone aria-hidden="true" size={16} className="mt-1 shrink-0 text-gold-accent" />
                  <span>+91 62359 58246</span>
                </a>
              </li>
              <li>
                <a
                  href="tel:+919952753900"
                  className={`flex items-start gap-3 rounded-sm transition-colors hover:text-white ${focusRingClass}`}
                >
                  <Phone aria-hidden="true" size={16} className="mt-1 shrink-0 text-gold-accent" />
                  <span>+91 99527 53900</span>
                </a>
              </li>
              <li>
                <StoreEmailLink
                  fallbackEmail={business.supportEmail}
                  className={`flex items-start gap-3 rounded-sm transition-colors hover:text-white ${focusRingClass}`}
                >
                  <Mail aria-hidden="true" size={16} className="mt-1 shrink-0 text-gold-accent" />
                  <StoreEmailAddress fallbackEmail={business.supportEmail} />
                </StoreEmailLink>
              </li>
            </ul>
          </div>
        </section>

        <nav aria-label="Legal" className="border-y border-[#2A3A47] py-5">
          <ul className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-center text-[13px] text-green-light">
            {legalLinks.map((link, index) => (
              <li key={link.href} className="flex items-center gap-3">
                {index > 0 && <span aria-hidden="true" className="text-green-light/70">·</span>}
                <Link
                  href={link.href}
                  className={`rounded-sm transition-colors hover:text-white ${focusRingClass}`}
                >
                  {link.label}
                </Link>
              </li>
            ))}
            <li className="flex items-center gap-3">
              <span aria-hidden="true" className="text-green-light/70">·</span>
              <CookieSettingsLink
                className={`rounded-sm text-gold-accent transition-colors hover:text-white ${focusRingClass}`}
              >
                Cookie settings
              </CookieSettingsLink>
            </li>
          </ul>
        </nav>

        <div className="flex flex-col items-center justify-between gap-3 pt-5 text-center sm:flex-row sm:text-left">
          <p className="text-xs text-green-light">
            © {currentYear} Butterfly Fresh Ride. All rights reserved. A Butterfly Groups brand.
          </p>
          <p className="font-serif text-xs italic text-green-light">
            Designed for comfort. Built for modern travel.
          </p>
        </div>
      </div>
    </footer>
  )
}
