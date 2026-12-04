import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

const productIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const MAX_RECENT_PRODUCTS = 5

export async function GET(request: Request) {
  const idsValue = new URL(request.url).searchParams.get('ids') ?? ''
  const ids = [...new Set(idsValue.split(',').filter(Boolean))]

  if (
    ids.length > MAX_RECENT_PRODUCTS ||
    ids.some((id) => !productIdPattern.test(id))
  ) {
    return NextResponse.json({ error: 'Invalid recently viewed product list.' }, { status: 400 })
  }
  if (ids.length === 0) return NextResponse.json({ products: [] })

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('products')
    .select(`
      id,
      name,
      slug,
      product_images ( url, alt, is_primary ),
      product_variants ( id, price, pack_quantity, is_active, sort_order )
    `)
    .in('id', ids)
    .eq('is_active', true)

  if (error) {
    console.error('Recently viewed products lookup failed:', error)
    return NextResponse.json({ error: 'Could not load recently viewed products.' }, { status: 500 })
  }

  const products = (data ?? [])
    .map((product) => ({
      ...product,
      product_images: [...product.product_images].sort(
        (a, b) => Number(b.is_primary) - Number(a.is_primary)
      ),
      product_variants: [...product.product_variants]
        .filter((variant) => variant.is_active)
        .sort((a, b) => a.sort_order - b.sort_order),
    }))
    .sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))

  return NextResponse.json(
    { products },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}
