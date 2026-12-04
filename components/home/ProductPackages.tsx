'use client'

import { motion } from 'framer-motion'
import { ShoppingBag, Zap } from 'lucide-react'
import { useCartStore } from '@/hooks/useCartStore'
import { formatPrice, calculateDiscount } from '@/lib/utils/helpers'
import { useRouter } from 'next/navigation'
import Image from 'next/image'

interface Variant {
  id: string
  name: string
  price: number
  compare_price: number | null
  pack_quantity: number
  stock: number
  low_stock_threshold: number | null
  is_active: boolean
  sort_order: number
  image_url?: string | null
  hover_image_url?: string | null
}

interface ProductPackagesProps {
  variants: Variant[]
  productId: string | null
  productName: string | null
  productImage: string | null
}

export default function ProductPackages({ variants, productId, productName, productImage }: ProductPackagesProps) {
  const addItem = useCartStore((s) => s.addItem)
  const router = useRouter()

  const handleAddToCart = (variant: Variant) => {
    if (!productId || !productName || variant.price <= 0 || variant.stock <= 0) return
    addItem({
      variantId: variant.id,
      productId,
      name: productName,
      variantName: variant.name,
      price: variant.price,
      comparePrice: variant.compare_price,
      image: variant.image_url || productImage || '',
      packQuantity: variant.pack_quantity,
      stock: variant.stock,
    })
  }

  const handleBuyNow = (variant: Variant) => {
    if (!productId || !productName || variant.price <= 0 || variant.stock <= 0) return
    handleAddToCart(variant)
    router.push('/checkout')
  }

  return (
    <section className="section-padding bg-white" id="packages" aria-label="Product packages">
      <div className="container-wide">
        <div className="text-center max-w-2xl mx-auto mb-14">
          <motion.p
            className="eyebrow mb-3"
            initial={{ opacity: 0, y: 15 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
          >
            Choose Your Pack
          </motion.p>
          <motion.h2
            className="font-serif text-3xl sm:text-4xl lg:text-5xl text-navy-dark leading-tight"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.1 }}
          >
            Product Packages &amp;
            <br />
            <span className="text-green-primary">Pricing</span>
          </motion.h2>
          <motion.p
            className="text-green-secondary mt-4 text-sm"
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ delay: 0.2 }}
          >
            Free shipping on orders above ₹999. All prices include GST.
          </motion.p>
        </div>

          {variants.length === 0 || !productId || !productName ? (
            <div className="py-16 text-center text-green-secondary" role="status">
              <p>Product pricing and availability are currently unavailable.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:gap-6 xl:grid-cols-4">
            {variants.map((variant, i) => {
              const discount = calculateDiscount(variant.price, variant.compare_price)
              const isBestValue = i === 2 // Third pack marked as best value

              return (
                <motion.div
                  key={variant.id}
                  className={`relative flex flex-col border-2 transition-all duration-300 hover:shadow-xl group ${
                    isBestValue
                      ? 'border-green-primary shadow-lg'
                      : 'border-silver hover:border-green-secondary'
                  }`}
                  initial={{ opacity: 0, y: 30 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.5, delay: i * 0.1 }}
                >
                  {/* Best value badge */}
                  {isBestValue && (
                    <div className="absolute -top-6 left-1/2 -translate-x-1/2 bg-green-primary text-white text-[10px] font-semibold tracking-widest uppercase px-4 py-1">
                      Best Value
                    </div>
                  )}

                  {/* Discount badge */}
                  {discount > 0 && (
                    <div className="absolute top-3 right-3 bg-gold-accent text-white text-[10px] font-bold px-2.5 py-1">
                      {discount}% OFF
                    </div>
                  )}

                  {/* Image */}
                  <div className="relative aspect-[4/5] bg-light-bg overflow-hidden">
                    {(variant.image_url || productImage) && (
                      <Image
                        src={variant.image_url || productImage || ''}
                        alt={`${productName} — ${variant.name}`}
                        fill
                        sizes="(max-width: 640px) 100vw, 25vw"
                        className={`object-cover transition-all duration-500 ${
                          variant.hover_image_url
                            ? 'group-hover:scale-105 group-hover:opacity-0'
                            : 'group-hover:scale-105'
                        }`}
                      />
                    )}
                    {variant.hover_image_url && (
                      <Image
                        src={variant.hover_image_url}
                        alt=""
                        fill
                        sizes="(max-width: 640px) 100vw, 25vw"
                        className="absolute inset-0 object-cover opacity-0 scale-105 transition-all duration-500 group-hover:opacity-100 group-hover:scale-100"
                      />
                    )}
                  </div>

                  {/* Content */}
                  <div className="p-3 sm:p-6 flex flex-col flex-1">
                    <h3 className="font-serif text-base sm:text-xl text-navy-dark mb-1">{variant.name}</h3>
                    <p className="text-green-secondary text-xs sm:text-sm mb-4">
                      {variant.pack_quantity} kit{variant.pack_quantity > 1 ? 's' : ''} — bedsheet + pillow cover + blanket
                    </p>

                    {/* Price */}
                    <div className="mb-5 flex items-baseline gap-2">
                        {variant.price > 0 ? (
                          <span className="text-xl sm:text-2xl font-bold text-navy-dark">
                            {formatPrice(variant.price)}
                          </span>
                        ) : (
                          <span className="text-sm font-semibold text-slate-600">Currently unavailable</span>
                        )}
                        {variant.price > 0 && variant.compare_price && variant.compare_price > variant.price && (
                        <span className="text-sm text-green-secondary line-through">
                          {formatPrice(variant.compare_price)}
                        </span>
                      )}
                    </div>

                    {/* Stock indicator */}
                    <div className="mb-5">
                      {variant.stock > 0 &&
                      variant.low_stock_threshold !== null &&
                      variant.stock <= variant.low_stock_threshold ? (
                        <span className="text-xs text-amber-600 font-medium">Only {variant.stock} left</span>
                      ) : variant.stock > 0 ? (
                        <span className="text-xs text-green-600 font-medium">✓ In Stock</span>
                      ) : (
                        <span className="text-xs text-red-500 font-medium">Out of Stock</span>
                      )}
                    </div>

                    <div className="mt-auto space-y-2">
                      <button
                        id={`add-to-cart-${variant.id}`}
                        onClick={() => handleAddToCart(variant)}
                        disabled={variant.stock === 0 || variant.price <= 0}
                        className="btn-outline w-full justify-center text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <ShoppingBag size={14} />
                        Add to Cart
                      </button>
                      <button
                        id={`buy-now-${variant.id}`}
                        onClick={() => handleBuyNow(variant)}
                        disabled={variant.stock === 0 || variant.price <= 0}
                        className={`w-full justify-center text-sm disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 py-3 px-5 font-semibold tracking-wide uppercase transition-all duration-300 ${
                          isBestValue
                            ? 'btn-primary'
                            : 'bg-navy-dark text-white hover:bg-green-primary'
                        }`}
                      >
                        <Zap size={14} />
                        Buy Now
                      </button>
                    </div>
                  </div>
                </motion.div>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}
