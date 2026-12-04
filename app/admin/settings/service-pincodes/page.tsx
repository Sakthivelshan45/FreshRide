import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import ServicePincodesManager from '@/components/admin/ServicePincodesManager'
import { checkAdminAccess } from '@/lib/admin/authorization'
import { createAdminClient } from '@/lib/supabase/admin'

export const metadata: Metadata = { title: 'Serviceable Pincodes | Admin' }

export default async function ServicePincodesPage() {
  const access = await checkAdminAccess('staff')
  if (!access.authorized) {
    if (access.status === 500) throw new Error(access.message)
    redirect(access.status === 401 ? '/account/login' : '/admin')
  }

  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('service_pincodes')
    .select('pincode, min_days, max_days, active')
    .order('pincode')

  if (error) {
    console.error('Serviceable pincodes page load failed:', error)
    throw new Error('Could not load serviceable pincodes.')
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8">
      <header>
        <h1 className="font-serif text-2xl text-navy-dark sm:text-3xl">Serviceable pincodes</h1>
        <p className="mt-1 text-sm text-green-secondary">
          Maintain delivery availability and day ranges. No pincodes are assumed or preloaded.
        </p>
      </header>
      <ServicePincodesManager initialPincodes={data ?? []} />
    </div>
  )
}
