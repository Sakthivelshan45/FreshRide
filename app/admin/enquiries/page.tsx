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

export default async function AdminEnquiriesPage() {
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

      <div className="max-w-6xl mx-auto p-8">
        <EnquiriesExportControls />
        <EnquiriesLiveView initialEnquiries={enquiries as BusinessEnquiry[]} />
      </div>
    </div>
  )
}
