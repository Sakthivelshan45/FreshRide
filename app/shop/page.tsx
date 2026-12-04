import type { Metadata } from 'next'
import Navbar from '@/components/layout/Navbar'
import Footer from '@/components/layout/Footer'
import ShopClient from './ShopClient'
import { createClient } from '@/lib/supabase/server'

export const metadata: Metadata = {
  title: 'Shop Disposable Travel Bedding Kits',
  description:
    'Browse all Butterfly Fresh Ride disposable travel bedding kit packs — single kits, packs of 5, 10 and bulk orders. Free shipping above ₹999.',
}

export default async function ShopPage() {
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
    product_id: string
    image_url: string | null
    hover_image_url: string | null
  }[] = []
  let productId: string | null = null
  let productName: string | null = null
  let productImage: string | null = null
  let unavailableError = false

  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from('products')
      .select(`
        id,
        name,
        product_variants(id, name, price, compare_price, pack_quantity, stock, low_stock_threshold, is_active, sort_order, product_id, image_url, hover_image_url),
        product_images(url, is_primary)
      `)
      .eq('slug', 'fresh-ride-kit')
      .eq('is_active', true)
      .maybeSingle()

    if (error) {
      console.error('Shop product lookup failed:', error)
      unavailableError = true
    }
    if (data) {
      productId = data.id
      productName = data.name
      const primaryImg = data.product_images.find((img) => img.is_primary)
      if (primaryImg) productImage = primaryImg.url
      variants = data.product_variants
        .filter((variant) => variant.is_active)
        .sort((a, b) => a.sort_order - b.sort_order)
    }
  } catch (error) {
    console.error('Shop products could not be loaded:', error)
    unavailableError = true
  }

  return (
    <>
      <Navbar />
      <main className="pt-24 min-h-screen">
        <ShopClient
          variants={variants}
          productId={productId}
          productName={productName}
          productImage={productImage}
          unavailableError={unavailableError}
        />
      </main>
      <Footer />
    </>
  )
}
