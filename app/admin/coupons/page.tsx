import { redirect } from 'next/navigation'
import CouponsManager from '@/components/admin/CouponsManager'
import { checkAdminAccess } from '@/lib/admin/authorization'

export const metadata = { title: 'Coupons | Admin' }

export default async function CouponsPage() {
  const access = await checkAdminAccess('staff')
  if (!access.authorized) {
    if (access.status === 500) throw new Error(access.message)
    redirect(access.status === 401 ? '/account/login' : '/admin')
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-[#183628] sm:text-3xl">Coupons</h1>
        <p className="mt-1 text-sm text-slate-600">Create and edit store discounts, usage limits and expiry dates.</p>
      </header>
      <CouponsManager />
    </div>
  )
}
