import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import NotificationHistory from '@/components/admin/notifications/NotificationHistory'

export const metadata: Metadata = { title: 'Notifications | Admin' }

export default function AdminNotificationsPage() {
  return (
    <div className="min-h-screen bg-[#F4F7F5]">
      <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
        <Link
          href="/admin"
          className="mb-4 inline-flex min-h-9 items-center gap-2 rounded-lg px-3 text-sm font-medium text-[#1F4D3A] transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52]"
        >
          <ArrowLeft aria-hidden="true" size={15} />
          Dashboard
        </Link>
        <NotificationHistory />
      </div>
    </div>
  )
}
