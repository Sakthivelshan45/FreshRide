import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import InventoryDashboard from '@/components/admin/InventoryDashboard'
import { checkAdminAccess } from '@/lib/admin/authorization'
import { loadInventorySnapshot } from '@/lib/inventory/server'

export const metadata: Metadata = { title: 'Inventory | Admin' }
export const dynamic = 'force-dynamic'

export default async function AdminInventoryPage() {
  const access = await checkAdminAccess('staff')
  if (!access.authorized) {
    if (access.status === 500) throw new Error(access.message)
    redirect(access.status === 401 ? '/account/login' : '/admin')
  }

  const snapshot = await loadInventorySnapshot()
  return <InventoryDashboard initialSnapshot={snapshot} />
}
