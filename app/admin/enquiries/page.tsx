import type { Metadata } from 'next'
import Link from 'next/link'
import type { Database } from '@/types/database'
import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { checkAdminAccess } from '@/lib/admin/authorization'
import { ArrowLeft, MessageSquare } from 'lucide-react'
import EnquiriesExportControls from '@/components/admin/EnquiriesExportControls'
import EnquiriesLiveView from '@/components/admin/EnquiriesLiveView'

export const metadata: Metadata = { title: 'B2B Enquiries | Admin' }

type BusinessEnquiry = Database['public']['Tables']['business_enquiries']['Row']

function getTodayInIndia() {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const year = parts.find((part) => part.type === 'year')?.value ?? ''
  const month = parts.find((part) => part.type === 'month')?.value ?? ''
  const day = parts.find((part) => part.type === 'day')?.value ?? ''
  return `${year}-${month}-${day}`
}

export default async function AdminEnquiriesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = await searchParams
  const initialFilters = {
    search: typeof params.q === 'string' ? params.q : '',
    status: typeof params.status === 'string' ? params.status : 'all',
    sort: typeof params.sort === 'string' ? params.sort : 'newest',
    dueOnly: params.due === '1',
  }
  const access = await checkAdminAccess('staff')
  if (!access.authorized) {
    if (access.status === 500) throw new Error(access.message)
    redirect(access.status === 401 ? '/account/login' : '/admin')
  }
  const { data: enquiries, error } = await createAdminClient()
    .from('business_enquiries')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) {
    console.error('Admin enquiries page load failed:', error)
    throw new Error('Could not load business enquiries.')
  }

  return (
    <div className="min-h-screen bg-light-bg">
      <header className="bg-navy-dark text-white px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <MessageSquare size={20} className="text-gold-accent" />
          <span className="font-medium">B2B Enquiries</span>
        </div>
        <Link href="/admin" className="text-xs text-green-light hover:text-white flex items-center gap-1">
          <ArrowLeft size={12} /> Dashboard
        </Link>
      </header>

      <div className="mx-auto max-w-6xl p-4 sm:p-6 lg:p-8">
        <EnquiriesExportControls />
        <EnquiriesLiveView
          initialEnquiries={enquiries as BusinessEnquiry[]}
          initialFilters={initialFilters}
          initialToday={getTodayInIndia()}
        />
      </div>
    </div>
  )
}
