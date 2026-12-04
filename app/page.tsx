import type { Metadata } from 'next'
import Navbar from '@/components/layout/Navbar'
import Footer from '@/components/layout/Footer'
import HeroSection from '@/components/home/HeroSection'
import TrustStrip from '@/components/home/TrustStrip'
import ProductIntroSection from '@/components/home/ProductIntroSection'
import WhyChooseSection from '@/components/home/WhyChooseSection'
import UseCasesSection from '@/components/home/UseCasesSection'
import HowToUseSection from '@/components/home/HowToUseSection'
import ProductPackages from '@/components/home/ProductPackages'
import B2BSection from '@/components/home/B2BSection'
import TestimonialCarousel from '@/components/home/TestimonialCarousel'
import FAQSection from '@/components/home/FAQSection'
import FinalCTASection from '@/components/home/FinalCTASection'
import { createClient } from '@/lib/supabase/server'
import type { Testimonial } from '@/types/database'

export const metadata: Metadata = {
  title: 'Butterfly Fresh Ride | Premium Disposable Travel Bedding Kit',
  description:
    'Shop Butterfly Fresh Ride disposable travel bedding kits — bedsheet, pillow cover & blanket in one convenient pack. Ideal for sleeper buses, hotels, hospitals and overnight travel.',
}

export default async function HomePage() {
  let variants: {
    id: string
    name: string
    price: number
    compare_price: number | null
    pack_quantity: number
    stock: number
    low_stock_threshold: number | null
    is_active: boolean
    sort_order: number
    image_url: string | null
    hover_image_url: string | null
  }[] = []
  let faqs: { id: string; question: string; answer: string }[] = []
  let testimonials: Testimonial[] = []
  let productId: string | null = null
  let productName: string | null = null
  let productImage: string | null = null

  try {
    const supabase = await createClient()

    const { data: productData, error: productError } = await supabase
      .from('products')
      .select(`
        id,
        name,
        product_variants(id, name, price, compare_price, pack_quantity, stock, low_stock_threshold, is_active, sort_order, image_url, hover_image_url),
        product_images(url, is_primary)
      `)
      .eq('slug', 'fresh-ride-kit')
      .eq('is_active', true)
      .maybeSingle()

    if (productError) {
      console.error('Homepage product packages lookup failed:', productError)
    }
    if (productData) {
      productId = productData.id
      productName = productData.name
      const primaryImg = productData.product_images.find((img) => img.is_primary)
      if (primaryImg) productImage = primaryImg.url
      variants = productData.product_variants
        .filter((variant) => variant.is_active)
        .sort((a, b) => a.sort_order - b.sort_order)
    }

    const { data: faqData, error: faqError } = await supabase
      .from('faqs')
      .select('*')
      .eq('is_active', true)
      .order('sort_order')
    if (faqError) {
      console.error('Homepage FAQ lookup failed:', faqError)
    } else {
      faqs = faqData ?? []
    }

    if (process.env.SHOW_APPROVED_TESTIMONIALS === 'true') {
      const { data: testimonialData, error: testimonialError } = await supabase
        .from('testimonials')
        .select('*')
        .eq('is_active', true)
        .eq('is_demo', false)
        .order('created_at', { ascending: false })
        .limit(6)
      if (testimonialError) {
        console.error('Homepage approved testimonials lookup failed:', testimonialError)
      } else {
        testimonials = testimonialData ?? []
      }
    }
  } catch (error) {
    console.error('Homepage Supabase data could not be loaded:', error)
  }

  return (
    <>
      <Navbar />
      <main>
        <HeroSection />
        <TrustStrip />
        <ProductIntroSection />

        <ProductPackages
          variants={variants}
          productId={productId}
          productName={productName}
          productImage={productImage}
        />


        <WhyChooseSection />
        <UseCasesSection />
        <HowToUseSection />

        <B2BSection />
        <TestimonialCarousel testimonials={testimonials} />
        <FAQSection faqs={faqs} />
        <FinalCTASection />
      </main>
      <Footer />
    </>
  )
}
