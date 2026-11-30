import type { Metadata } from 'next'
import { connection } from 'next/server'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import ContentEditor from '@/components/admin/ContentEditor'
import { defaultContactPageContent, parseContactPageContent } from '@/src/config/contact-page'
import { createClient } from '@/lib/supabase/server'
import type { FAQ, Testimonial } from '@/types/database'

export const metadata: Metadata = { title: 'Content Management | Admin' }

export default async function AdminContentPage() {
  await connection()
  let faqs: FAQ[] = []
  let testimonials: Testimonial[] = []
  let contact = defaultContactPageContent
  let loadError: string | null = null

  try {
    const supabase = await createClient()
    const [faqResult, testimonialResult, contactResult] = await Promise.all([
      supabase.from('faqs').select('*').order('sort_order'),
      supabase.from('testimonials').select('*').order('created_at', { ascending: false }),
      supabase.from('site_settings').select('value').eq('key', 'contact_page').maybeSingle(),
    ])

    if (faqResult.error) {
      console.error('Admin FAQ content load failed:', faqResult.error)
      loadError = 'Could not load FAQs. Apply the latest Supabase migration, then reload this page.'
    } else {
      faqs = faqResult.data ?? []
    }

    if (testimonialResult.error) {
      console.error('Admin testimonial content load failed:', testimonialResult.error)
      loadError = 'Could not load reviews. Apply the latest Supabase migration, then reload this page.'
    } else {
      testimonials = testimonialResult.data ?? []
    }

    if (contactResult.error) {
      console.error('Admin contact page content load failed:', contactResult.error)
      loadError = 'Could not load contact page settings. Apply the latest Supabase migration, then reload this page.'
    } else if (contactResult.data?.value) {
      contact = parseContactPageContent(contactResult.data.value)
    }
  } catch (error) {
    console.error('Admin content load failed:', error)
    loadError = 'Could not connect to the content database. Check the Supabase configuration and latest migration.'
  }

  return (
    <>
      <header className="flex items-center justify-end px-4 pt-4 sm:px-6 lg:px-8">
        <Link href="/admin" className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-green-secondary transition hover:bg-white hover:text-navy-dark">
          <ArrowLeft size={15} /> Dashboard
        </Link>
      </header>
      <ContentEditor
        initialFaqs={faqs}
        initialTestimonials={testimonials}
        initialContact={contact}
        loadError={loadError}
      />
    </>
  )
}
