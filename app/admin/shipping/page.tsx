import { redirect } from 'next/navigation'
import { ExternalLink, Truck } from 'lucide-react'
import { DataTable, EmptyState } from '@/components/admin/AdminPrimitives'
import { checkAdminAccess } from '@/lib/admin/authorization'
import { createAdminClient } from '@/lib/supabase/admin'

export const metadata = { title: 'Shipping | Admin' }

export default async function ShippingPage() {
  const access = await checkAdminAccess('staff')
  if (!access.authorized) {
    if (access.status === 500) throw new Error(access.message)
    redirect(access.status === 401 ? '/account/login' : '/admin')
  }

  const { data: orders, error } = await createAdminClient()
    .from('orders')
    .select('id, order_number, customer_name, customer_phone, fulfillment_status, courier_name, tracking_number, tracking_url, shipped_at, estimated_delivery_at')
    .in('fulfillment_status', ['confirmed', 'processing', 'shipped', 'delivered'])
    .order('created_at', { ascending: false })
    .limit(200)
  if (error) {
    console.error('Admin shipping list load failed:', error)
    throw new Error('Could not load shipment records.')
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
      <header className="flex items-start gap-3">
        <span className="mt-1 flex h-10 w-10 items-center justify-center rounded-lg bg-[#EEF5F0] text-[#1F4D3A]"><Truck aria-hidden="true" size={19} /></span>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#183628] sm:text-3xl">Shipping</h1>
          <p className="mt-1 text-sm text-slate-600">View tracking details and delivery estimates. Mark shipments from the order details panel.</p>
        </div>
      </header>
      {orders.length === 0 ? (
        <EmptyState title="No shipments yet" description="Confirmed orders and their tracking details will appear here." />
      ) : (
        <DataTable caption="Order shipping and tracking records" headers={['Order', 'Customer', 'Status', 'Courier', 'Tracking / AWB', 'Shipped', 'Estimated delivery']}>
          {orders.map((order) => (
            <tr key={order.id}>
              <td className="px-4 py-3 font-medium text-[#183628]">{order.order_number}</td>
              <td className="px-4 py-3">{order.customer_name}<span className="mt-0.5 block text-xs text-slate-500">{order.customer_phone}</span></td>
              <td className="px-4 py-3 capitalize">{order.fulfillment_status.replace(/_/g, ' ')}</td>
              <td className="px-4 py-3">{order.courier_name || '—'}</td>
              <td className="px-4 py-3">
                {order.tracking_number ? (
                  order.tracking_url ? <a href={order.tracking_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-[#1F4D3A] underline-offset-2 hover:underline">{order.tracking_number}<ExternalLink aria-hidden="true" size={13} /></a> : order.tracking_number
                ) : '—'}
              </td>
              <td className="whitespace-nowrap px-4 py-3">{order.shipped_at ? new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }).format(new Date(order.shipped_at)) : '—'}</td>
              <td className="whitespace-nowrap px-4 py-3">{order.estimated_delivery_at ? new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }).format(new Date(`${order.estimated_delivery_at}T00:00:00Z`)) : '—'}</td>
            </tr>
          ))}
        </DataTable>
      )}
      {orders.length === 200 && <p className="text-xs text-slate-500">Showing the 200 most recent orders. Use Orders to search older shipments.</p>}
    </div>
  )
}
