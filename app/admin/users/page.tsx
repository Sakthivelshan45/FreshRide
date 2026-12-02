import { redirect } from 'next/navigation'
import AdminUsers from '@/components/admin/AdminUsers'
import { checkAdminAccess } from '@/lib/admin/authorization'

export const metadata = { title: 'Administrator users | Admin' }

export default async function AdminUsersPage() {
  const access = await checkAdminAccess('owner')
  if (!access.authorized) {
    if (access.status === 500) throw new Error(access.message)
    redirect(access.status === 401 ? '/account/login' : '/admin')
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6 lg:p-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-[#183628] sm:text-3xl">Administrator users</h1>
        <p className="mt-1 text-sm text-slate-600">Manage administrator access and promote existing FreshRide users. Staff cannot access GST settings, invoices or reports.</p>
      </header>
      <AdminUsers currentUserId={access.userId} />
    </div>
  )
}
