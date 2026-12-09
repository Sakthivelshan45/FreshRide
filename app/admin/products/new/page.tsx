import type { Metadata } from 'next'
import ProductForm from '@/components/admin/ProductForm'
import { checkAdminAccess } from '@/lib/admin/authorization'

export const metadata: Metadata = { title: 'Add Product | Admin' }

export default async function NewProductPage() {
  const access = await checkAdminAccess()
  if (!access.authorized && access.status === 500) throw new Error(access.message)
  const canEditCosts = access.authorized && access.role === 'owner'

  return (
    <div className="p-8 max-w-3xl">
      <h1 className="font-serif text-3xl text-navy-dark mb-2">Add New Product</h1>
      <p className="text-green-secondary text-sm mb-8">Fill in the details to add a new product to your store.</p>
      <ProductForm canEditCosts={canEditCosts} />
    </div>
  )
}
