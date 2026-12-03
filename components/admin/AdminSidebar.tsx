'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname, useRouter } from 'next/navigation'
import {
  LayoutDashboard,
  MessageSquare,
  Package,
  ShoppingBag,
  Settings,
  Users,
  CreditCard,
  ExternalLink,
  FileText,
  ScrollText as QuotesIcon,
  Menu,
  BarChart3,
  RotateCcw,
  ScrollText,
  Tag,
  Truck,
  UserCog,
  X,
} from 'lucide-react'
import AdminSignOutButton from '@/components/admin/AdminSignOutButton'
import type { AdminRole } from '@/lib/admin/authorization'
import { useRealtimeTable, type AdminRealtimeListener } from '@/lib/hooks/useRealtimeTable'

const navGroups = [
  {
    label: 'Overview',
    items: [{ href: '/admin', icon: LayoutDashboard, label: 'Dashboard' }],
  },
  {
    label: 'Store management',
    items: [
      { href: '/admin/orders', icon: ShoppingBag, label: 'Orders' },
      { href: '/admin/products', icon: Package, label: 'Products' },
      { href: '/admin/customers', icon: Users, label: 'Customers' },
      { href: '/admin/coupons', icon: Tag, label: 'Coupons' },
    ],
  },
  {
    label: 'Sales & operations',
    items: [
      { href: '/admin/payments', icon: CreditCard, label: 'Payments' },
      { href: '/admin/enquiries', icon: MessageSquare, label: 'B2B enquiries' },
      { href: '/admin/quotes', icon: QuotesIcon, label: 'Quotes' },
      { href: '/admin/invoices', icon: FileText, label: 'Invoices', ownerOnly: true },
      { href: '/admin/shipping', icon: Truck, label: 'Shipping' },
      { href: '/admin/refunds', icon: RotateCcw, label: 'Refunds' },
    ],
  },
  {
    label: 'Reports',
    items: [{ href: '/admin/reports', icon: BarChart3, label: 'GST reports', ownerOnly: true }],
  },
  {
    label: 'Configuration',
    items: [
      { href: '/admin/settings/gst', icon: Settings, label: 'Business and GST', ownerOnly: true },
      { href: '/admin/settings/store', icon: Settings, label: 'Store settings', ownerOnly: true },
      { href: '/admin/users', icon: UserCog, label: 'Users', ownerOnly: true },
      { href: '/admin/activity', icon: ScrollText, label: 'Activity log' },
      { href: '/admin/content', icon: Settings, label: 'Website content' },
    ],
  },
]

export default function AdminSidebar({
  role,
  pendingOrders,
  newEnquiries,
  pendingRefunds: initialPendingRefunds,
}: {
  role: AdminRole
  pendingOrders: number
  newEnquiries: number
  pendingRefunds: number
}) {
  const pathname = usePathname()
  const router = useRouter()
  const [open, setOpen] = useState(false)

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [open])

  const refreshBadgeCounts = useCallback(() => {
    router.refresh()
  }, [router])
  const handleBadgeTableChange = refreshBadgeCounts
  const badgeListeners = useMemo<AdminRealtimeListener[]>(() => [
    {
      id: 'sidebar-order-count',
      source: 'postgres_changes',
      table: 'orders',
      events: ['INSERT', 'UPDATE', 'DELETE'],
      onChange: handleBadgeTableChange,
    },
    {
      id: 'sidebar-enquiry-count',
      source: 'postgres_changes',
      table: 'business_enquiries',
      events: ['INSERT', 'UPDATE', 'DELETE'],
      onChange: handleBadgeTableChange,
    },
    {
      id: 'sidebar-refund-count',
      source: 'postgres_changes',
      table: 'refunds',
      events: ['INSERT', 'UPDATE', 'DELETE'],
      onChange: handleBadgeTableChange,
    },
  ], [handleBadgeTableChange])

  useRealtimeTable({
    channelName: 'admin:sidebar-counts',
    listeners: badgeListeners,
    onConnected: refreshBadgeCounts,
    onConnectionError: refreshBadgeCounts,
  })

  return (
    <>
      <div className="fixed inset-x-0 top-0 z-40 flex h-14 items-center justify-between border-b border-white/10 bg-[#1F4D3A] px-4 lg:hidden">
        <Link href="/admin" onClick={() => setOpen(false)} className="flex items-center gap-2.5 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
          <span className="relative h-8 w-8 shrink-0">
            <Image src="/images/logo1.png" alt="" fill sizes="32px" className="object-contain" />
          </span>
          <span>
            <span className="block text-xs font-bold tracking-widest text-white">BUTTERFLY</span>
            <span className="block text-[9px] tracking-widest text-green-100">STORE ADMIN</span>
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls="admin-navigation"
          aria-label={open ? 'Close admin navigation' : 'Open admin navigation'}
          className="rounded-lg p-2 text-white transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          {open ? <X aria-hidden="true" size={20} /> : <Menu aria-hidden="true" size={20} />}
        </button>
      </div>

      {open && (
        <button
          type="button"
          aria-label="Close admin navigation"
          className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      <aside
        id="admin-navigation"
        className={`fixed inset-y-0 left-0 z-50 flex w-[min(18rem,88vw)] flex-col border-r border-white/10 bg-[#1F4D3A] text-white transition-transform duration-200 motion-reduce:transition-none lg:w-60 ${
          open ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="flex h-[72px] items-center gap-3 border-b border-white/10 px-5">
          <span className="relative h-9 w-9 shrink-0">
            <Image src="/images/logo1.png" alt="" fill sizes="36px" className="object-contain" />
          </span>
          <span>
            <span className="block text-xs font-bold tracking-widest">BUTTERFLY</span>
            <span className="mt-0.5 block text-[9px] tracking-widest text-green-100">FRESHRIDE ADMIN</span>
          </span>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close admin navigation"
            className="ml-auto rounded p-1 text-green-100 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white lg:hidden"
          >
            <X aria-hidden="true" size={17} />
          </button>
        </div>

        <nav aria-label="Admin navigation" className="flex-1 space-y-5 overflow-y-auto px-3 py-5">
          {navGroups.map((group) => {
            const items = group.items.filter((item) => !('ownerOnly' in item && item.ownerOnly) || role === 'owner')
            if (!items.length) return null
            return (
            <section key={group.label}>
              <h2 className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-green-100/75">
                {group.label}
              </h2>
              <ul className="space-y-1">
                {items.map(({ href, icon: Icon, label }) => {
                  const active = pathname === href || (href !== '/admin' && pathname.startsWith(href))
                  const count = href === '/admin/orders'
                    ? pendingOrders
                    : href === '/admin/enquiries'
                      ? newEnquiries
                      : href === '/admin/refunds'
                        ? initialPendingRefunds
                        : 0
                  return (
                    <li key={href}>
                      <Link
                        href={href}
                        onClick={() => setOpen(false)}
                        aria-current={active ? 'page' : undefined}
                        className={`flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                          active
                            ? 'bg-white/15 text-white shadow-sm'
                            : 'text-green-50/85 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <Icon aria-hidden="true" size={17} strokeWidth={1.8} />
                        <span className="min-w-0 flex-1">{label}</span>
                        {count > 0 && (
                          <span className="inline-flex h-7 min-w-8 items-center justify-center rounded-full bg-amber-400 px-2.5 text-xs font-bold tabular-nums text-[#183628] shadow-sm" aria-label={`${count} ${label.toLowerCase()}`}>
                            {count > 99 ? '99+' : count}
                          </span>
                        )}
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </section>
            )
          })}
        </nav>

        <div className="space-y-1 border-t border-white/10 p-3">
          <Link
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-green-50/85 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <ExternalLink aria-hidden="true" size={16} />
            View store
          </Link>
          <AdminSignOutButton />
        </div>
      </aside>
    </>
  )
}
