import { redirect } from 'next/navigation'
import InvoicesList from '@/components/admin/InvoicesList'
import { checkAdminAccess } from '@/lib/admin/authorization'

export const metadata = { title: 'Invoices | Admin' }

export default async function InvoicesPage() {
  const access = await checkAdminAccess('owner')
  if (!access.authorized) {
    if (access.status === 500) throw new Error(access.message)
    redirect(access.status === 401 ? '/account/login' : '/admin')
  }

  return (
    <div className="mx-auto max-w-[1480px] space-y-5 p-4 sm:p-6 lg:p-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-[#183628] sm:text-3xl">Invoices</h1>
        <p className="mt-1 text-sm text-slate-600">Search, review and export issued GST invoices.</p>
      </header>
      <InvoicesList />
    </div>
  )
}
