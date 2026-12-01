import { redirect } from 'next/navigation'
import RefundsList from '@/components/admin/RefundsList'
import { checkAdminAccess } from '@/lib/admin/authorization'

export const metadata = { title: 'Refunds | Admin' }

export default async function RefundsPage() {
  const access = await checkAdminAccess('staff')
  if (!access.authorized) {
    if (access.status === 500) throw new Error(access.message)
    redirect(access.status === 401 ? '/account/login' : '/account')
  }

  return (
    <div className="mx-auto max-w-[1480px] space-y-5 p-4 sm:p-6 lg:p-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-[#183628] sm:text-3xl">Refunds</h1>
        <p className="mt-1 text-sm text-slate-600">Review requests and issue a credit note when a refund is completed.</p>
      </header>
      <RefundsList owner={access.role === 'owner'} />
    </div>
  )
}
