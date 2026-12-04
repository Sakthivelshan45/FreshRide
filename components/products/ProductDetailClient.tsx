'use client'

import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { AnimatePresence, motion } from 'framer-motion'
import {
  BusFront,
  Check,
  ChevronDown,
  Feather,
  Heart,
  Leaf,
  Package,
  Plus,
  Shield,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  TentTree,
  TrainFront,
  Truck,
  Users,
  Zap,
  Minus,
  RotateCcw,
  type LucideIcon,
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useCartStore } from '@/hooks/useCartStore'
import { usePublicStoreContact } from '@/components/layout/usePublicStoreContact'
import ProductImageGallery from '@/components/products/ProductImageGallery'
import { formatPrice } from '@/lib/utils/helpers'
import type { ProductContent } from '@/lib/validations/schemas'

type ProductVariant = {
  id: string
  name: string
  price: number
  compare_price: number | null
  pack_quantity: number
  stock: number
  low_stock_threshold: number | null
  is_active: boolean
  sort_order: number
}

type ProductImage = {
  url: string
  alt: string | null
  is_primary: boolean
  sort_order: number
}

export type ProductDetailData = {
  id: string
  name: string
  slug: string
  description: string | null
  short_description: string | null
  category: string | null
  feature_tags: string[]
  product_content: ProductContent | null
  variants: ProductVariant[]
  images: ProductImage[]
}

export type RelatedProductData = {
  id: string
  name: string
  slug: string
  images: ProductImage[]
  variants: { price: number; pack_quantity: number; is_active: boolean; sort_order: number }[]
}

type PincodeResult =
  | { serviceable: true; minDays: number; maxDays: number }
  | { serviceable: false; message: string }

type RecentProduct = {
  id: string
  name: string
  slug: string
  product_images: { url: string; alt: string | null; is_primary: boolean }[]
  product_variants: { id: string; price: number; pack_quantity: number; is_active: boolean; sort_order: number }[]
}

const highlightIcons: Record<string, LucideIcon> = {
  check: Check,
  feather: Feather,
  heart: Heart,
  leaf: Leaf,
  package: Package,
  shield: ShieldCheck,
  sparkles: Sparkles,
}

const audienceIcons: LucideIcon[] = [TrainFront, BusFront, Users, TentTree, Package]
const recentIdsKey = 'fresh-ride-recently-viewed'
const productIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const reducedMotionQuery = '(prefers-reduced-motion: reduce)'

function subscribeToReducedMotion(onChange: () => void) {
  const mediaQuery = window.matchMedia(reducedMotionQuery)
  mediaQuery.addEventListener('change', onChange)
  return () => mediaQuery.removeEventListener('change', onChange)
}

function getReducedMotionSnapshot() {
  return window.matchMedia(reducedMotionQuery).matches
}

function usePrefersReducedMotion() {
  return useSyncExternalStore(subscribeToReducedMotion, getReducedMotionSnapshot, () => false)
}

function isRecentProduct(value: unknown): value is RecentProduct {
  if (typeof value !== 'object' || value === null) return false
  const product = value as Record<string, unknown>
  return (
    typeof product.id === 'string' &&
    typeof product.name === 'string' &&
    typeof product.slug === 'string' &&
    Array.isArray(product.product_images) &&
    product.product_images.every((image) =>
      typeof image === 'object' &&
      image !== null &&
      typeof image.url === 'string' &&
      (typeof image.alt === 'string' || image.alt === null) &&
      typeof image.is_primary === 'boolean'
    ) &&
    Array.isArray(product.product_variants) &&
    product.product_variants.every((variant) =>
      typeof variant === 'object' &&
      variant !== null &&
      typeof variant.id === 'string' &&
      typeof variant.price === 'number' &&
      typeof variant.pack_quantity === 'number' &&
      typeof variant.is_active === 'boolean' &&
      typeof variant.sort_order === 'number'
    )
  )
}

function PincodeChecker({
  enabled,
  unavailable,
}: {
  enabled: boolean
  unavailable: boolean
}) {
  const [pincode, setPincode] = useState('')
  const [result, setResult] = useState<PincodeResult | null>(null)
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(false)

  if (!enabled) {
    if (!unavailable) return null
    return (
      <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" role="status">
        Delivery availability checking is temporarily unavailable.
      </p>
    )
  }

  const checkPincode = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setChecking(true)
    setError('')
    setResult(null)

    try {
      const response = await fetch('/api/service-pincodes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pincode }),
      })
      const body: unknown = await response.json()
      if (!response.ok) {
        const message =
          typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string'
            ? body.error
            : 'Could not check delivery availability. Please try again.'
        throw new Error(message)
      }

      if (
        typeof body !== 'object' ||
        body === null ||
        !('serviceable' in body) ||
        typeof body.serviceable !== 'boolean'
      ) {
        throw new Error('The delivery check returned an invalid response.')
      }
      if (body.serviceable) {
        if (
          !('minDays' in body) ||
          !('maxDays' in body) ||
          typeof body.minDays !== 'number' ||
          typeof body.maxDays !== 'number'
        ) {
          throw new Error('The delivery check returned an invalid estimate.')
        }
        setResult({ serviceable: true, minDays: body.minDays, maxDays: body.maxDays })
      } else {
        if (!('message' in body) || typeof body.message !== 'string') {
          throw new Error('The delivery check returned an invalid response.')
        }
        setResult({ serviceable: false, message: body.message })
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not check delivery availability.')
    } finally {
      setChecking(false)
    }
  }

  return (
    <div className="rounded-xl border border-silver bg-light-bg p-4">
      <form onSubmit={checkPincode} className="flex flex-col gap-3 sm:flex-row">
        <div className="min-w-0 flex-1">
          <label htmlFor="delivery-pincode" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-navy-dark">
            Check delivery by pincode
          </label>
          <input
            id="delivery-pincode"
            value={pincode}
            onChange={(event) => {
              setPincode(event.target.value.replace(/[^0-9]/g, '').slice(0, 6))
              setResult(null)
              setError('')
            }}
            inputMode="numeric"
            autoComplete="postal-code"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            aria-describedby="delivery-pincode-message"
            className="min-h-11 w-full rounded-md border border-silver bg-white px-3 text-sm text-navy-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary"
            placeholder="Enter 6-digit pincode"
          />
        </div>
        <button
          type="submit"
          disabled={checking || pincode.length !== 6}
          className="btn-outline min-h-11 justify-center self-end px-5 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {checking ? 'Checking...' : 'Check'}
        </button>
      </form>
      <div id="delivery-pincode-message" className="mt-3 text-sm" aria-live="polite">
        {error && <p className="text-red-700" role="alert">{error}</p>}
        {result?.serviceable && (
          <p className="font-medium text-green-800" role="status">
            Delivery estimate: {result.minDays === result.maxDays
              ? `${result.minDays} business days`
              : `${result.minDays}-${result.maxDays} business days`}
          </p>
        )}
        {result && !result.serviceable && (
          <p className="text-amber-900" role="status">{result.message}</p>
        )}
      </div>
    </div>
  )
}

function ProductFaqItem({ question, answer }: { question: string; answer: string }) {
  const [isOpen, setIsOpen] = useState(false)
  const prefersReducedMotion = usePrefersReducedMotion()
  const id = useId()
  const triggerId = `${id}-trigger`
  const panelId = `${id}-panel`

  return (
    <motion.article
      layout
      transition={{ layout: { duration: prefersReducedMotion ? 0 : 0.18, ease: 'easeOut' } }}
      className="overflow-hidden rounded-xl border border-silver bg-white px-5"
    >
      <h3>
        <button
          id={triggerId}
          type="button"
          aria-expanded={isOpen}
          aria-controls={panelId}
          onClick={() => setIsOpen((open) => !open)}
          className="flex min-h-14 w-full items-center justify-between gap-4 py-2 text-left font-semibold text-navy-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-green-primary"
        >
          <span>{question}</span>
          <ChevronDown
            aria-hidden="true"
            size={18}
            className={`shrink-0 transition-transform duration-200 motion-reduce:transition-none ${isOpen ? 'rotate-180' : ''}`}
          />
        </button>
      </h3>
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            id={panelId}
            role="region"
            aria-labelledby={triggerId}
            initial={prefersReducedMotion ? false : { opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.18, ease: 'easeOut' }}
            className="border-t border-silver"
          >
            <p className="py-4 text-sm leading-relaxed text-green-secondary">{answer}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.article>
  )
}

function RecentlyViewedProducts({ currentProductId }: { currentProductId: string }) {
  const [products, setProducts] = useState<RecentProduct[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    let previousIds: string[] = []

    try {
      const stored: unknown = JSON.parse(sessionStorage.getItem(recentIdsKey) ?? '[]')
      if (Array.isArray(stored)) {
        previousIds = stored.filter(
          (id): id is string => typeof id === 'string' && productIdPattern.test(id) && id !== currentProductId
        ).slice(0, 5)
      }
    } catch (storageError) {
      console.error('Recently viewed products could not be read from session storage:', storageError)
    }

    try {
      sessionStorage.setItem(
        recentIdsKey,
        JSON.stringify([currentProductId, ...previousIds].slice(0, 5))
      )
    } catch (storageError) {
      console.error('Recently viewed products could not be saved to session storage:', storageError)
    }

    if (previousIds.length === 0) return () => { active = false }

    fetch(`/api/products/recently-viewed?ids=${encodeURIComponent(previousIds.join(','))}`, {
      cache: 'no-store',
    })
      .then(async (response) => {
        const body: unknown = await response.json()
        if (!response.ok) {
          const message =
            typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string'
              ? body.error
              : 'Could not load recently viewed products.'
          throw new Error(message)
        }
        if (
          typeof body !== 'object' ||
          body === null ||
          !('products' in body) ||
          !Array.isArray(body.products) ||
          !body.products.every(isRecentProduct)
        ) {
          throw new Error('Recently viewed products returned an invalid response.')
        }
        if (active) setProducts(body.products)
      })
      .catch((requestError: unknown) => {
        console.error('Recently viewed products could not be loaded:', requestError)
        if (active) setError('Recently viewed products could not be loaded.')
      })

    return () => { active = false }
  }, [currentProductId])

  if (products.length === 0 && !error) return null

  return (
    <section className="mt-14 border-t border-silver pt-10" aria-labelledby="recently-viewed-heading">
      <h2 id="recently-viewed-heading" className="mb-6 font-serif text-2xl text-navy-dark">
        Recently viewed
      </h2>
      {error && products.length === 0 && (
        <p className="text-sm text-red-700" role="status">{error}</p>
      )}
      {products.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {products.map((product) => {
            const image = product.product_images.find((item) => item.is_primary) ?? product.product_images[0]
            const variant = product.product_variants[0]
            return (
              <Link
                key={product.id}
                href={`/products/${product.slug}`}
                className="group overflow-hidden rounded-xl border border-silver bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary"
              >
                <div className="relative aspect-square bg-light-bg">
                  {image && (
                    <Image
                      src={image.url}
                      alt={image.alt?.trim() || product.name}
                      fill
                      sizes="(max-width: 640px) 50vw, 25vw"
                      className="object-contain p-3 transition-transform duration-200 group-hover:scale-[1.02]"
                    />
                  )}
                </div>
                <div className="p-4">
                  <h3 className="font-serif text-base text-navy-dark">{product.name}</h3>
                  {variant && <p className="mt-1 text-sm font-semibold text-green-primary">{formatPrice(variant.price)}</p>}
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </section>
  )
}

export default function ProductDetailClient({
  product,
  relatedProducts,
  pincodeCheckerEnabled,
  pincodeLookupUnavailable,
}: {
  product: ProductDetailData
  relatedProducts: RelatedProductData[]
  pincodeCheckerEnabled: boolean
  pincodeLookupUnavailable: boolean
}) {
  const firstInStockVariant = product.variants.find((variant) => variant.stock > 0)
  const [selectedVariantId, setSelectedVariantId] = useState(
    firstInStockVariant?.id ?? product.variants[0]?.id ?? ''
  )
  const [quantity, setQuantity] = useState(1)
  const [activeImage, setActiveImage] = useState(0)
  const [addedToCart, setAddedToCart] = useState(false)
  const [showStickyBuyBar, setShowStickyBuyBar] = useState(false)
  const buyBoxRef = useRef<HTMLDivElement>(null)
  const addItem = useCartStore((state) => state.addItem)
  const router = useRouter()
  const storeContact = usePublicStoreContact()
  const prefersReducedMotion = usePrefersReducedMotion()
  const revealProps = {
    initial: { opacity: 0, y: 12 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, amount: 0.12 },
    transition: { duration: prefersReducedMotion ? 0 : 0.22, ease: 'easeOut' as const },
  }

  useEffect(() => {
    const buyBox = buyBoxRef.current
    if (!buyBox) return

    const observer = new IntersectionObserver(
      ([entry]) => setShowStickyBuyBar(!entry.isIntersecting),
      { threshold: 0 }
    )
    observer.observe(buyBox)
    return () => observer.disconnect()
  }, [])

  const selectedVariant = product.variants.find((variant) => variant.id === selectedVariantId)
  const mainImage = product.images[activeImage]?.url ?? product.images[0]?.url ?? ''
  const singleKitVariant = product.variants.find(
    (variant) => variant.is_active && variant.pack_quantity === 1 && variant.price > 0
  )
  const perKitPrice =
    selectedVariant && selectedVariant.pack_quantity > 0
      ? selectedVariant.price / selectedVariant.pack_quantity
      : null
  const comparisonPrice =
    singleKitVariant && selectedVariant
      ? singleKitVariant.price * selectedVariant.pack_quantity
      : null
  const savePercent =
    comparisonPrice !== null &&
    selectedVariant &&
    selectedVariant.pack_quantity > 1 &&
    comparisonPrice > selectedVariant.price
      ? Math.round(((comparisonPrice - selectedVariant.price) / comparisonPrice) * 100)
      : 0
  const isPurchasable = Boolean(
    selectedVariant &&
    selectedVariant.price > 0 &&
    selectedVariant.pack_quantity > 0 &&
    selectedVariant.stock > 0
  )
  const whatsappNumber = storeContact?.whatsapp_number
  const whatsappMessage = selectedVariant
    ? `Hi, I am interested in a bulk order for ${product.name} - ${selectedVariant.name}. Please share more details.`
    : `Hi, I am interested in a bulk order for ${product.name}. Please share more details.`
  const whatsappUrl = whatsappNumber
    ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(whatsappMessage)}`
    : null

  const handleAdd = () => {
    if (!selectedVariant || !isPurchasable) return
    for (let index = 0; index < quantity; index++) {
      addItem({
        variantId: selectedVariant.id,
        productId: product.id,
        name: product.name,
        variantName: selectedVariant.name,
        price: selectedVariant.price,
        comparePrice: selectedVariant.compare_price,
        image: mainImage,
        packQuantity: selectedVariant.pack_quantity,
        stock: selectedVariant.stock,
      })
    }
    setAddedToCart(true)
    setTimeout(() => setAddedToCart(false), 2500)
  }

  const handleBuyNow = () => {
    handleAdd()
    if (isPurchasable) router.push('/checkout')
  }

  const stockMessage = selectedVariant
    ? selectedVariant.stock <= 0
      ? 'Out of stock'
      : selectedVariant.low_stock_threshold !== null &&
          selectedVariant.stock <= selectedVariant.low_stock_threshold
        ? `Only ${selectedVariant.stock} left`
        : 'In stock'
    : 'Currently unavailable'

  return (
    <div className="bg-white pb-20 md:pb-0">
      <div className="container-wide py-8 sm:py-12">
        <section id="overview" className="grid items-start gap-8 lg:grid-cols-2 lg:gap-14">
          <ProductImageGallery
            images={product.images}
            productName={product.name}
            activeIndex={activeImage}
            onChange={setActiveImage}
          />

          <div ref={buyBoxRef} className="space-y-5">
            {product.category && (
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-green-secondary">
                {product.category}
              </p>
            )}
            <h1 className="font-serif text-3xl leading-tight text-navy-dark sm:text-4xl">{product.name}</h1>
            {product.short_description && (
              <p className="border-l-2 border-green-primary pl-4 text-sm leading-relaxed text-green-secondary">
                {product.short_description}
              </p>
            )}

            {selectedVariant && selectedVariant.price > 0 ? (
              <div className="space-y-1">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="text-3xl font-bold text-navy-dark">{formatPrice(selectedVariant.price)}</span>
                  {selectedVariant.compare_price !== null && selectedVariant.compare_price > selectedVariant.price && (
                    <span className="text-lg text-slate-500 line-through">{formatPrice(selectedVariant.compare_price)}</span>
                  )}
                </div>
                {perKitPrice !== null && (
                  <p className="text-sm text-green-secondary">{formatPrice(perKitPrice)} per kit</p>
                )}
                {savePercent > 0 && (
                  <p className="text-sm font-semibold text-green-800">You save {savePercent}% on this pack</p>
                )}
              </div>
            ) : (
              <p className="text-lg font-semibold text-slate-600">Currently unavailable</p>
            )}

            {product.variants.length > 0 ? (
              <>
                <div>
                  <h2 className="mb-3 text-xs font-semibold uppercase tracking-widest text-navy-dark">Pack size</h2>
                  <div className="flex flex-wrap gap-2">
                    {product.variants.map((variant) => (
                      <button
                        key={variant.id}
                        type="button"
                        onClick={() => { setSelectedVariantId(variant.id); setQuantity(1) }}
                        disabled={variant.stock <= 0}
                        aria-pressed={selectedVariant?.id === variant.id}
                        className={`min-h-10 rounded-full border px-4 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary disabled:cursor-not-allowed disabled:opacity-50 ${
                          selectedVariant?.id === variant.id
                            ? 'border-green-primary bg-green-primary text-white'
                            : 'border-silver text-navy-dark hover:border-green-primary'
                        }`}
                      >
                        {variant.name}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="mb-2 text-xs font-semibold uppercase tracking-widest text-navy-dark">Quantity</h2>
                    <div className="flex items-center rounded-full border border-silver">
                      <button
                        type="button"
                        onClick={() => setQuantity((value) => Math.max(1, value - 1))}
                        disabled={!isPurchasable || quantity <= 1}
                        aria-label="Decrease quantity"
                        className="flex h-10 w-10 items-center justify-center rounded-full text-navy-dark hover:bg-light-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary disabled:opacity-40"
                      >
                        <Minus size={14} />
                      </button>
                      <span className="w-10 text-center text-sm font-semibold tabular-nums" aria-live="polite">{quantity}</span>
                      <button
                        type="button"
                        onClick={() => setQuantity((value) => Math.min(selectedVariant?.stock ?? 1, value + 1))}
                        disabled={!isPurchasable || quantity >= (selectedVariant?.stock ?? 1)}
                        aria-label="Increase quantity"
                        className="flex h-10 w-10 items-center justify-center rounded-full text-navy-dark hover:bg-light-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary disabled:opacity-40"
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                  </div>
                  <p
                    className={`text-sm font-semibold ${
                      selectedVariant?.stock === 0
                        ? 'text-red-700'
                        : selectedVariant?.low_stock_threshold !== null &&
                            selectedVariant?.low_stock_threshold !== undefined &&
                            selectedVariant.stock <= selectedVariant.low_stock_threshold
                          ? 'text-amber-800'
                          : 'text-green-800'
                    }`}
                    role="status"
                  >
                    {stockMessage}
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    id="pdp-add-cart"
                    onClick={handleAdd}
                    disabled={!isPurchasable}
                    className={`btn-outline min-h-12 justify-center disabled:cursor-not-allowed disabled:opacity-50 ${
                      addedToCart ? 'border-green-600 bg-green-50 text-green-800' : ''
                    }`}
                  >
                    <ShoppingBag size={16} />
                    {addedToCart ? 'Added to Cart' : 'Add to Cart'}
                  </button>
                  <button
                    type="button"
                    id="pdp-buy-now"
                    onClick={handleBuyNow}
                    disabled={!isPurchasable}
                    className="btn-primary min-h-12 justify-center disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Zap size={16} />
                    Buy Now
                  </button>
                </div>
              </>
            ) : (
              <p className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900" role="status">
                This product is currently unavailable.
              </p>
            )}

            <PincodeChecker enabled={pincodeCheckerEnabled} unavailable={pincodeLookupUnavailable} />

            {whatsappUrl && selectedVariant && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-green-primary px-5 text-sm font-semibold text-green-primary transition-colors hover:bg-green-primary hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary"
              >
                <Users size={16} />
                Bulk order? Chat on WhatsApp
              </a>
            )}

            <div className="grid grid-cols-3 gap-3 border-t border-silver pt-5">
              {[
                { icon: Shield, label: 'Secure Payment' },
                { icon: Truck, label: 'Fast Delivery' },
                { icon: RotateCcw, label: 'Easy Returns' },
              ].map(({ icon: Icon, label }) => (
                <div key={label} className="flex flex-col items-center gap-2 text-center">
                  <Icon aria-hidden="true" size={20} className="text-green-primary" />
                  <span className="text-xs text-green-secondary">{label}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <nav
          aria-label="Product sections"
          className="sticky top-20 z-20 mt-8 hidden border-y border-silver bg-white/95 backdrop-blur md:block"
        >
          <div className="flex items-center gap-8 overflow-x-auto">
            <a href="#overview" className="shrink-0 py-4 text-sm font-semibold text-green-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary">
              Overview
            </a>
            {(product.description || product.feature_tags.length > 0) && (
              <a href="#product-overview-details" className="shrink-0 py-4 text-sm font-medium text-green-secondary hover:text-green-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary">
                Details
              </a>
            )}
            {product.product_content?.faqs && product.product_content.faqs.length > 0 && (
              <a href="#faqs" className="shrink-0 py-4 text-sm font-medium text-green-secondary hover:text-green-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary">
                FAQs
              </a>
            )}
            <a href="#reviews" className="shrink-0 py-4 text-sm font-medium text-green-secondary hover:text-green-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary">
              Reviews
            </a>
          </div>
        </nav>

        {(product.description || product.feature_tags.length > 0) && (
          <motion.section {...revealProps} id="product-overview-details" className="pdp-scroll-reveal mx-auto mt-14 max-w-4xl scroll-mt-32 border-t border-silver pt-10">
            <h2 className="mb-4 font-serif text-2xl text-navy-dark">Product details</h2>
            {product.description && (
              <p className="whitespace-pre-line text-sm leading-relaxed text-green-secondary">{product.description}</p>
            )}
            {product.feature_tags.length > 0 && (
              <ul className="mt-6 grid gap-3 sm:grid-cols-2">
                {product.feature_tags.map((tag) => (
                  <li key={tag} className="flex items-center gap-3 rounded-lg border border-silver bg-light-bg px-4 py-3 text-sm text-navy-dark">
                    <Shield aria-hidden="true" size={16} className="shrink-0 text-green-primary" />
                    {tag}
                  </li>
                ))}
              </ul>
            )}
          </motion.section>
        )}

        {product.product_content?.highlights && product.product_content.highlights.length > 0 && (
          <motion.section {...revealProps} className="pdp-scroll-reveal mt-14 border-y border-silver py-8" aria-labelledby="product-highlights-heading">
            <h2 id="product-highlights-heading" className="sr-only">Product highlights</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {product.product_content.highlights.map((highlight, index) => {
                const Icon = highlightIcons[highlight.icon?.toLowerCase() ?? ''] ?? Sparkles
                return (
                  <div key={`${highlight.title}-${index}`} className="flex gap-3 rounded-xl bg-light-bg p-4">
                    <Icon aria-hidden="true" size={20} className="mt-0.5 shrink-0 text-green-primary" />
                    <div>
                      <h3 className="text-sm font-semibold text-navy-dark">{highlight.title}</h3>
                      <p className="mt-1 text-xs leading-relaxed text-green-secondary">{highlight.description}</p>
                    </div>
                  </div>
                )
              })}
            </div>
          </motion.section>
        )}

        {product.product_content?.kit_contents && product.product_content.kit_contents.length > 0 && (
          <motion.section {...revealProps} className="pdp-scroll-reveal mt-14" aria-labelledby="kit-contents-heading">
            <h2 id="kit-contents-heading" className="mb-6 font-serif text-2xl text-navy-dark">What&apos;s in the kit</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {product.product_content.kit_contents.map((item, index) => (
                <article key={`${item.name}-${index}`} className="rounded-xl border border-silver bg-white p-5">
                  <Package aria-hidden="true" size={22} className="mb-4 text-green-primary" />
                  <h3 className="font-serif text-lg text-navy-dark">{item.name}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-green-secondary">{item.description}</p>
                  {(item.size || item.material) && (
                    <dl className="mt-4 space-y-1 border-t border-silver pt-3 text-xs">
                      {item.size && <div><dt className="inline font-semibold text-navy-dark">Size: </dt><dd className="inline text-green-secondary">{item.size}</dd></div>}
                      {item.material && <div><dt className="inline font-semibold text-navy-dark">Material: </dt><dd className="inline text-green-secondary">{item.material}</dd></div>}
                    </dl>
                  )}
                </article>
              ))}
            </div>
          </motion.section>
        )}

        {product.product_content?.how_to_use && product.product_content.how_to_use.length > 0 && (
          <motion.section {...revealProps} className="pdp-scroll-reveal mt-14 rounded-2xl bg-light-bg p-5 sm:p-8" aria-labelledby="how-to-use-heading">
            <h2 id="how-to-use-heading" className="mb-6 font-serif text-2xl text-navy-dark">How to use</h2>
            <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {product.product_content.how_to_use.map((step, index) => (
                <li key={`${step.title}-${index}`} className="rounded-xl border border-silver bg-white p-5">
                  <span className="mb-4 flex h-9 w-9 items-center justify-center rounded-full bg-green-primary text-sm font-bold text-white">
                    {index + 1}
                  </span>
                  <h3 className="font-semibold text-navy-dark">{step.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-green-secondary">{step.description}</p>
                </li>
              ))}
            </ol>
          </motion.section>
        )}

        {product.product_content?.comparison && product.product_content.comparison.length > 0 && (
          <motion.section {...revealProps} className="pdp-scroll-reveal mt-14" aria-labelledby="comparison-heading">
            <h2 id="comparison-heading" className="mb-6 font-serif text-2xl text-navy-dark">Why choose this</h2>
            <div className="overflow-x-auto rounded-xl border border-silver">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="bg-light-bg text-xs uppercase tracking-wide text-green-secondary">
                  <tr>
                    <th scope="col" className="px-4 py-3">Comparison</th>
                    <th scope="col" className="px-4 py-3">Fresh Ride kit</th>
                    <th scope="col" className="px-4 py-3">Other bedding</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-silver">
                  {product.product_content.comparison.map((row, index) => (
                    <tr key={`${row.factor}-${index}`}>
                      <th scope="row" className="px-4 py-3 font-semibold text-navy-dark">{row.factor}</th>
                      <td className="px-4 py-3 text-green-secondary">{row.fresh_ride}</td>
                      <td className="px-4 py-3 text-green-secondary">{row.other_bedding}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </motion.section>
        )}

        {product.product_content?.specifications && product.product_content.specifications.length > 0 && (
          <motion.section {...revealProps} id="specifications" className="pdp-scroll-reveal mt-14 scroll-mt-32" aria-labelledby="product-specifications-heading">
            <h2 id="product-specifications-heading" className="mb-6 font-serif text-2xl text-navy-dark">Specifications</h2>
            <dl className="mx-auto max-w-3xl divide-y divide-silver rounded-xl border border-silver">
              {product.product_content.specifications.map((specification, index) => (
                <div key={`${specification.label}-${index}`} className="grid gap-1 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_2fr] sm:gap-4">
                  <dt className="text-sm font-semibold text-navy-dark">{specification.label}</dt>
                  <dd className="whitespace-pre-line text-sm text-green-secondary">{specification.value}</dd>
                </div>
              ))}
            </dl>
          </motion.section>
        )}

        {product.product_content?.audiences && product.product_content.audiences.length > 0 && (
          <motion.section {...revealProps} className="pdp-scroll-reveal mt-14" aria-labelledby="audiences-heading">
            <h2 id="audiences-heading" className="mb-6 font-serif text-2xl text-navy-dark">Who it&apos;s for</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {product.product_content.audiences.map((audience, index) => {
                const Icon = audienceIcons[index % audienceIcons.length]
                return (
                  <article key={`${audience.title}-${index}`} className="rounded-xl border border-silver p-5">
                    <Icon aria-hidden="true" size={22} className="mb-4 text-green-primary" />
                    <h3 className="font-serif text-lg text-navy-dark">{audience.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-green-secondary">{audience.description}</p>
                  </article>
                )
              })}
            </div>
          </motion.section>
        )}

        <motion.section {...revealProps} className="pdp-scroll-reveal mt-14 border-t border-silver pt-10" aria-labelledby="delivery-returns-heading">
          <h2 id="delivery-returns-heading" className="mb-6 font-serif text-2xl text-navy-dark">Delivery and returns</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <details className="group rounded-xl border border-silver bg-white p-4">
              <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-3 font-semibold text-navy-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary">
                Shipping information
                <ChevronDown aria-hidden="true" size={18} className="shrink-0 transition-transform group-open:rotate-180" />
              </summary>
              <p className="mt-3 text-sm text-green-secondary">
                See our <Link href="/shipping-policy" className="font-semibold text-green-primary underline underline-offset-2">Shipping Policy</Link> for current delivery information.
              </p>
            </details>
            <details className="group rounded-xl border border-silver bg-white p-4">
              <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-3 font-semibold text-navy-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary">
                Returns and refunds
                <ChevronDown aria-hidden="true" size={18} className="shrink-0 transition-transform group-open:rotate-180" />
              </summary>
              <p className="mt-3 text-sm text-green-secondary">
                See our <Link href="/return-policy" className="font-semibold text-green-primary underline underline-offset-2">Returns and Refund Policy</Link> for the applicable terms.
              </p>
            </details>
          </div>
        </motion.section>

        {product.product_content?.faqs && product.product_content.faqs.length > 0 && (
          <motion.section {...revealProps} id="faqs" className="pdp-scroll-reveal mx-auto mt-14 max-w-3xl scroll-mt-32" aria-labelledby="product-faq-heading">
            <h2 id="product-faq-heading" className="mb-6 font-serif text-2xl text-navy-dark">Frequently asked questions</h2>
            <div className="space-y-3">
              {product.product_content.faqs.map((faq, index) => (
                <ProductFaqItem key={`${faq.question}-${index}`} question={faq.question} answer={faq.answer} />
              ))}
            </div>
          </motion.section>
        )}

        <motion.section {...revealProps} id="reviews" className="pdp-scroll-reveal mt-14 scroll-mt-32 border-t border-silver pt-10" aria-labelledby="reviews-heading">
          <h2 id="reviews-heading" className="mb-5 font-serif text-2xl text-navy-dark">Customer reviews</h2>
          <div className="rounded-xl border border-dashed border-silver bg-light-bg px-5 py-8 text-center">
            <Sparkles aria-hidden="true" size={24} className="mx-auto mb-3 text-green-primary" />
            <p className="font-semibold text-navy-dark">Be the first to review</p>
            <p className="mt-1 text-sm text-green-secondary">There are no approved product reviews yet.</p>
          </div>
        </motion.section>

        {relatedProducts.length > 0 && (
          <motion.section {...revealProps} className="pdp-scroll-reveal mt-14 border-t border-silver pt-10" aria-labelledby="related-products-heading">
            <h2 id="related-products-heading" className="mb-6 font-serif text-2xl text-navy-dark">Related products</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {relatedProducts.map((related) => {
                const image = related.images.find((item) => item.is_primary) ?? related.images[0]
                const variant = related.variants
                  .filter((item) => item.is_active)
                  .slice()
                  .sort((a, b) => a.sort_order - b.sort_order)[0]
                return (
                  <Link
                    key={related.id}
                    href={`/products/${related.slug}`}
                    className="group overflow-hidden rounded-xl border border-silver bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary"
                  >
                    <div className="relative aspect-square bg-light-bg">
                      {image && (
                        <Image
                          src={image.url}
                          alt={image.alt?.trim() || related.name}
                          fill
                          sizes="(max-width: 640px) 50vw, 25vw"
                          className="object-contain p-3 transition-transform duration-200 group-hover:scale-[1.02]"
                        />
                      )}
                    </div>
                    <div className="p-4">
                      <h3 className="font-serif text-base text-navy-dark">{related.name}</h3>
                      {variant && <p className="mt-1 text-sm font-semibold text-green-primary">{formatPrice(variant.price)}</p>}
                    </div>
                  </Link>
                )
              })}
            </div>
          </motion.section>
        )}

        <RecentlyViewedProducts currentProductId={product.id} />
      </div>

      {showStickyBuyBar && product.variants.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-silver bg-white/95 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(15,35,25,0.12)] backdrop-blur md:hidden">
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-xs text-green-secondary">{selectedVariant?.name ?? 'Pack unavailable'}</p>
              <p className="text-base font-bold text-navy-dark">
                {selectedVariant && selectedVariant.price > 0 ? formatPrice(selectedVariant.price) : 'Currently unavailable'}
              </p>
            </div>
            <button
              type="button"
              id="pdp-sticky-add-cart"
              onClick={handleAdd}
              disabled={!isPurchasable}
              className={`min-h-11 shrink-0 justify-center px-5 disabled:cursor-not-allowed disabled:opacity-50 ${
                addedToCart ? 'btn-outline border-green-600 bg-green-50 text-green-800' : 'btn-primary'
              }`}
            >
              {addedToCart ? <Check size={16} /> : <ShoppingBag size={16} />}
              {addedToCart ? 'Added to Cart' : 'Add to Cart'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
