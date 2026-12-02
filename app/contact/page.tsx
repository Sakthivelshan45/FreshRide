import type { Metadata } from 'next'
import { connection } from 'next/server'
import Link from 'next/link'
import { ArrowRight, ArrowUpRight, Building2, Mail, MapPin, Phone } from 'lucide-react'
import Navbar from '@/components/layout/Navbar'
import Footer from '@/components/layout/Footer'
import StoreEmailLink, { StoreEmailAddress } from '@/components/layout/StoreEmailLink'
import { createClient } from '@/lib/supabase/server'
import { defaultContactPageContent, parseContactPageContent } from '@/src/config/contact-page'

export const metadata: Metadata = {
  title: 'Contact Us | Butterfly Fresh Ride',
  description: 'Get in touch with Butterfly Fresh Ride for product enquiries, bulk orders or customer support.',
}

export default async function ContactPage() {
  await connection()
  let content = defaultContactPageContent
  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from('site_settings')
      .select('value')
      .eq('key', 'contact_page')
      .maybeSingle()
    if (error) {
      console.error('Contact page settings load failed:', error)
    } else if (data?.value) {
      content = parseContactPageContent(data.value)
    }
  } catch (error) {
    console.error('Contact page settings load failed:', error)
  }

  const phoneHref = content.phone.replace(/[^\d+]/g, '')
  const directionsHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(content.address)}`

  return (
    <>
      <Navbar />
      <main className="min-h-screen bg-light-bg pt-20">
        <section className="relative overflow-hidden bg-gradient-green text-white">
          <div aria-hidden="true" className="pointer-events-none absolute -right-32 -top-40 h-[28rem] w-[28rem] rounded-full border border-white/10" />
          <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-20 h-80 w-80 rounded-full border border-white/10" />

          <div className="container-wide relative grid gap-12 py-16 sm:py-20 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-16 lg:py-24">
            <div>
              <p className="mb-4 text-xs font-bold uppercase tracking-[0.2em] text-gold-accent">{content.eyebrow}</p>
              <h1 className="max-w-2xl font-serif text-4xl leading-[1.1] sm:text-5xl lg:text-6xl">
                {content.headline}
              </h1>
              <p className="mt-6 max-w-xl text-base leading-7 text-white/80 sm:text-lg">
                {content.description}
              </p>
            </div>

            <div className="rounded-[28px] bg-white p-6 text-navy-dark shadow-[0_24px_70px_rgba(23,35,45,0.2)] sm:p-8">
              <p className="eyebrow mb-2">{content.contactEyebrow}</p>
              <h2 className="mb-6 font-serif text-2xl text-navy-dark sm:text-3xl">{content.contactTitle}</h2>

              <div className="space-y-3">
                <a
                  href={`tel:${phoneHref}`}
                  className="group flex items-center gap-4 rounded-2xl border border-silver p-4 transition-colors hover:border-green-primary hover:bg-light-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary"
                >
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-light-bg text-green-primary transition-colors group-hover:bg-green-primary group-hover:text-white">
                    <Phone size={20} aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold uppercase tracking-wide text-green-secondary">{content.phoneLabel}</span>
                    <span className="mt-1 block break-words text-sm font-semibold text-navy-dark sm:text-base">{content.phone}</span>
                  </span>
                  <ArrowUpRight size={18} aria-hidden="true" className="ml-auto shrink-0 text-green-secondary transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </a>

                <StoreEmailLink
                  fallbackEmail={content.email}
                  className="group flex items-center gap-4 rounded-2xl border border-silver p-4 transition-colors hover:border-green-primary hover:bg-light-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary"
                >
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-light-bg text-green-primary transition-colors group-hover:bg-green-primary group-hover:text-white">
                    <Mail size={20} aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold uppercase tracking-wide text-green-secondary">{content.emailLabel}</span>
                    <StoreEmailAddress fallbackEmail={content.email} className="mt-1 block break-all text-sm font-semibold text-navy-dark sm:text-base" />
                  </span>
                  <ArrowUpRight size={18} aria-hidden="true" className="ml-auto shrink-0 text-green-secondary transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </StoreEmailLink>
              </div>
            </div>
          </div>
        </section>

        <section className="container-wide grid gap-5 py-12 sm:py-16 md:grid-cols-2 md:gap-6">
          <div className="rounded-[28px] border border-silver bg-white p-6 sm:p-8">
            <span className="mb-5 flex h-12 w-12 items-center justify-center rounded-full bg-light-bg text-green-primary">
              <MapPin size={21} aria-hidden="true" />
            </span>
            <p className="eyebrow mb-2">{content.addressEyebrow}</p>
            <h2 className="font-serif text-2xl text-navy-dark">{content.addressTitle}</h2>
            <p className="mt-3 max-w-lg break-words text-sm leading-6 text-green-secondary">{content.address}</p>
            <a
              href={directionsHref}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-full border border-green-primary px-5 text-sm font-semibold text-green-primary transition-colors hover:bg-green-primary hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary focus-visible:ring-offset-2"
            >
              {content.directionsLabel}
              <ArrowUpRight size={16} aria-hidden="true" />
            </a>
          </div>

          <div className="flex flex-col items-start justify-between gap-8 rounded-[28px] bg-navy-dark p-6 text-white sm:p-8">
            <div>
              <span className="mb-5 flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-gold-accent">
                <Building2 size={21} aria-hidden="true" />
              </span>
              <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-gold-accent">{content.businessEyebrow}</p>
              <h2 className="font-serif text-2xl text-white sm:text-3xl">{content.businessTitle}</h2>
              <p className="mt-3 max-w-lg text-sm leading-6 text-green-light">
                {content.businessDescription}
              </p>
            </div>
            <Link
              href="/business#enquiry"
              className="inline-flex min-h-12 items-center gap-2 rounded-full bg-gold-accent px-6 text-sm font-bold text-navy-dark transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-accent focus-visible:ring-offset-2 focus-visible:ring-offset-navy-dark"
            >
              {content.businessButtonLabel}
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </section>
      </main>
      <Footer />
    </>
  )
}
