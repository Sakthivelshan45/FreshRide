import type { Metadata } from 'next'
import { createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import ProductForm from '@/components/admin/ProductForm'
import { checkAdminAccess } from '@/lib/admin/authorization'
import { createAdminClient } from '@/lib/supabase/admin'

export const metadata: Metadata = { title: 'Edit Product | Admin' }

type Props = { params: Promise<{ id: string }> }

export default async function EditProductPage({ params }: Props) {
  const { id } = await params
  const supabase = await createClient()

  const { data: product } = await supabase
    .from('products')
    .select('*, product_variants(*), product_images(*)')
    .eq('id', id)
    .single()

  if (!product) notFound()

  const access = await checkAdminAccess()
  if (!access.authorized && access.status === 500) throw new Error(access.message)
  const canEditCosts = access.authorized && access.role === 'owner'
  let productForForm = product
  if (canEditCosts && product.product_variants.length) {
    const adminClient = createAdminClient()
    const { data: costs, error: costsError } = await adminClient
      .from('product_variant_costs')
      .select('variant_id, cost_price')
      .in('variant_id', product.product_variants.map((variant) => variant.id))
    if (costsError) {
      console.error('Product cost load failed:', costsError)
      throw new Error('Could not load product cost data.')
    }

    const costByVariant = new Map((costs ?? []).map((cost) => [cost.variant_id, Number(cost.cost_price)]))
    productForForm = {
      ...product,
      product_variants: product.product_variants.map((variant) => ({
        ...variant,
        cost_price: costByVariant.get(variant.id) ?? null,
      })),
    }
  }

  return (
    <div className="p-8 max-w-3xl">
      <h1 className="font-serif text-3xl text-navy-dark mb-2">Edit Product</h1>
      <p className="text-green-secondary text-sm mb-8">Update product details, pricing and status.</p>
      <ProductForm product={productForForm} canEditCosts={canEditCosts} />
    </div>
  )
}
