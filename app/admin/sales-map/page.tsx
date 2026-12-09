import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import SalesMapDashboard from '@/components/admin/SalesMapDashboard'
import { checkAdminAccess } from '@/lib/admin/authorization'

export const metadata: Metadata = { title: 'Live Sales Map | Admin' }
export const dynamic = 'force-dynamic'

export default async function SalesMapPage() {
  const access = await checkAdminAccess('staff')
  if (!access.authorized) {
    if (access.status === 500) throw new Error(access.message)
    redirect(access.status === 401 ? '/account/login' : '/admin')
  }

  return <SalesMapDashboard role={access.role} />
}
