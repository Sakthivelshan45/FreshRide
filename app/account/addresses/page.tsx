import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { redirect } from 'next/navigation'
import AddressManager from '@/components/account/AddressManager'
import { createClient } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Saved Addresses | Butterfly Fresh Ride' }

export default async function AddressesPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/account/login')

  const { data: addresses, error } = await supabase
    .from('addresses')
    .select('id, user_id, name, phone, line1, line2, city, state, pincode, is_default, created_at')
    .eq('user_id', user.id)
    .order('is_default', { ascending: false })
    .order('created_at', { ascending: false })

  if (error) {
    console.error('Saved address list load failed:', error)
    throw new Error('Could not load your saved addresses.')
  }

  return (
    <main className="min-h-screen bg-light-bg pt-20">
      <div className="container-wide section-padding mx-auto max-w-4xl py-10 sm:py-14">
        <Link
          href="/account"
          className="mb-5 inline-flex min-h-10 items-center gap-2 rounded text-sm text-green-secondary transition-colors hover:text-green-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary focus-visible:ring-offset-2"
        >
          <ArrowLeft size={15} aria-hidden="true" />
          My Account
        </Link>
        <AddressManager userId={user.id} initialAddresses={addresses ?? []} />
      </div>
    </main>
  )
}
