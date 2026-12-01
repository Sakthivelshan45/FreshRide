import { redirect } from 'next/navigation'
import GSTReports from '@/components/admin/GSTReports'
import { checkAdminAccess } from '@/lib/admin/authorization'

export const metadata = { title: 'GST reports | Admin' }

export default async function GSTReportsPage() {
  const access = await checkAdminAccess('owner')
  if (!access.authorized) {
    if (access.status === 500) throw new Error(access.message)
    redirect(access.status === 401 ? '/account/login' : '/admin')
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-[#183628] sm:text-3xl">GST reports</h1>
        <p className="mt-1 text-sm text-slate-600">Monthly summaries from issued invoices and credit notes.</p>
      </header>
      <GSTReports />
    </div>
  )
}
