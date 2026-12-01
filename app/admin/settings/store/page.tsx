import { redirect } from 'next/navigation'
import StoreSettingsForm from '@/components/admin/StoreSettingsForm'
import { checkAdminAccess } from '@/lib/admin/authorization'

export const metadata = { title: 'Store settings | Admin' }

export default async function StoreSettingsPage() {
  const access = await checkAdminAccess('owner')
  if (!access.authorized) {
    if (access.status === 500) throw new Error(access.message)
    redirect(access.status === 401 ? '/account/login' : '/admin')
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6 lg:p-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-[#183628] sm:text-3xl">Store settings</h1>
        <p className="mt-1 text-sm text-slate-600">Manage checkout shipping charges and store contact details.</p>
      </header>
      <StoreSettingsForm />
    </div>
  )
}
