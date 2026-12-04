import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Navbar from '@/components/layout/Navbar'
import Footer from '@/components/layout/Footer'
import ProductDetailClient, {
  type ProductDetailData,
  type RelatedProductData,
} from '@/components/products/ProductDetailClient'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { productContentSchema } from '@/lib/validations/schemas'

type Props = {
  params: Promise<{ slug: string }>
}

function serializeJsonLd(value: unknown) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  try {
    const supabase = await createClient()
    const { data: product, error } = await supabase
      .from('products')
      .select('name, short_description, description, product_images(url, alt, is_primary)')
      .eq('slug', slug)
      .eq('is_active', true)
      .maybeSingle()

    if (error) {
      console.error('Product metadata lookup failed:', error)
      return { title: 'Product details unavailable' }
    }
    if (!product) return { title: 'Product Not Found' }

    const description = product.short_description || product.description || ''
    const primaryImage = product.product_images.find((image) => image.is_primary) ?? product.product_images[0]
    const canonical = `/products/${encodeURIComponent(slug)}`

    return {
      title: product.name,
      description,
      alternates: { canonical },
      openGraph: {
        type: 'website',
        title: `${product.name} | Butterfly Fresh Ride`,
        description,
        url: canonical,
        images: primaryImage ? [{ url: primaryImage.url, alt: primaryImage.alt || product.name }] : [],
      },
    }
  } catch (error) {
    console.error('Product metadata request failed:', error)
    return { title: 'Product details unavailable' }
  }
}

function ProductUnavailable({ message }: { message: string }) {
  return (
    <>
      <Navbar />
      <main className="min-h-[60vh] bg-light-bg px-4 pb-16 pt-28">
        <div className="mx-auto max-w-2xl rounded-2xl border border-silver bg-white p-8 text-center sm:p-12">
          <h1 className="font-serif text-2xl text-navy-dark">Product currently unavailable</h1>
          <p className="mt-3 text-sm text-green-secondary" role="alert">{message}</p>
        </div>
      </main>
      <Footer />
    </>
  )
}

export default async function ProductDetailPage({ params }: Props) {
  const { slug } = await params
  let product: ProductDetailData | null = null

  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from('products')
      .select(`
        id,
        name,
        slug,
        description,
        short_description,
        category,
        feature_tags,
        product_content,
        product_images ( url, alt, is_primary, sort_order ),
        product_variants (
          id,
          name,
          price,
          compare_price,
          pack_quantity,
          stock,
          low_stock_threshold,
          is_active,
          sort_order
        )
      `)
      .eq('slug', slug)
      .eq('is_active', true)
      .maybeSingle()

    if (error) {
      console.error('Product detail lookup failed:', error)
      return <ProductUnavailable message="We could not load this product. Please try again later." />
    }
    if (!data) notFound()

    const content = productContentSchema.safeParse(data.product_content)
    if (!content.success && data.product_content !== null) {
      console.error('Product content validation failed:', content.error.flatten().fieldErrors)
    }

    product = {
      id: data.id,
      name: data.name,
      slug: data.slug,
      description: data.description,
      short_description: data.short_description,
      category: data.category,
      feature_tags: data.feature_tags ?? [],
      product_content: content.success ? content.data : null,
      images: (data.product_images ?? [])
        .slice()
        .sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order),
      variants: (data.product_variants ?? [])
        .filter((variant) => variant.is_active)
        .sort((a, b) => a.sort_order - b.sort_order),
    }
  } catch (error) {
    console.error('Product detail request failed:', error)
    return <ProductUnavailable message="We could not load this product. Please try again later." />
  }

  if (!product) return <ProductUnavailable message="We could not load this product. Please try again later." />

  let relatedProducts: RelatedProductData[] = []
  if (product.category) {
    try {
      const supabase = await createClient()
      const { data, error } = await supabase
        .from('products')
        .select(`
          id,
          name,
          slug,
          product_images ( url, alt, is_primary, sort_order ),
          product_variants ( price, pack_quantity, is_active, sort_order )
        `)
        .eq('is_active', true)
        .eq('category', product.category)
        .neq('id', product.id)
        .limit(4)

      if (error) {
        console.error('Related products lookup failed:', error)
      } else {
        relatedProducts = (data ?? []).map((related) => ({
          id: related.id,
          name: related.name,
          slug: related.slug,
          images: (related.product_images ?? [])
            .slice()
            .sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order),
          variants: related.product_variants ?? [],
        }))
      }
    } catch (error) {
      console.error('Related products request failed:', error)
    }
  }

  let pincodeCheckerEnabled = false
  let pincodeLookupUnavailable = false
  try {
    const supabaseAdmin = createAdminClient()
    const { count, error } = await supabaseAdmin
      .from('service_pincodes')
      .select('pincode', { count: 'exact', head: true })
      .eq('active', true)

    if (error) {
      console.error('Serviceable pincode availability check failed:', error)
      pincodeLookupUnavailable = true
    } else {
      pincodeCheckerEnabled = (count ?? 0) > 0
    }
  } catch (error) {
    console.error('Serviceable pincode availability request failed:', error)
    pincodeLookupUnavailable = true
  }

  const siteOrigin = new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://butterflyfreshride.com').origin
  const canonicalUrl = new URL(`/products/${encodeURIComponent(product.slug)}`, siteOrigin).toString()
  const pricedVariants = product.variants.filter((variant) => variant.price > 0 && variant.pack_quantity > 0)
  const productJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    ...(product.short_description || product.description
      ? { description: product.short_description || product.description }
      : {}),
    ...(product.images.length > 0
      ? { image: product.images.map((image) => new URL(image.url, siteOrigin).toString()) }
      : {}),
    url: canonicalUrl,
    ...(pricedVariants.length > 0
      ? {
          offers: pricedVariants.map((variant) => ({
            '@type': 'Offer',
            name: variant.name,
            priceCurrency: 'INR',
            price: variant.price.toFixed(2),
            availability: variant.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
            url: canonicalUrl,
            })),
        }
      : {}),
  }
  const productFaqs = product.product_content?.faqs ?? []
  const faqJsonLd = productFaqs.length > 0
    ? {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: productFaqs.map((faq) => ({
          '@type': 'Question',
          name: faq.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: faq.answer,
          },
        })),
      }
    : null

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(productJsonLd) }}
      />
      {faqJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(faqJsonLd) }}
        />
      )}
      <Navbar />
      <main className="min-h-screen pt-20">
        <ProductDetailClient
          product={product}
          relatedProducts={relatedProducts}
          pincodeCheckerEnabled={pincodeCheckerEnabled}
          pincodeLookupUnavailable={pincodeLookupUnavailable}
        />
      </main>
      <Footer />
    </>
  )
}
