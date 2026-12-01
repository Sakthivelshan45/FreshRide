import { notFound, redirect } from 'next/navigation'
import InvoiceDetails from '@/components/admin/InvoiceDetails'
import { checkAdminAccess } from '@/lib/admin/authorization'
import { createAdminClient } from '@/lib/supabase/admin'
import type { Json } from '@/types/database'

export const metadata = { title: 'Invoice details | Admin' }

function getLogoPath(snapshot: Json) {
  if (typeof snapshot !== 'object' || snapshot === null || Array.isArray(snapshot)) return null
  return typeof snapshot.logo_path === 'string' && snapshot.logo_path.length > 0 ? snapshot.logo_path : null
}

export default async function InvoiceDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const access = await checkAdminAccess('owner')
  if (!access.authorized) {
    if (access.status === 500) throw new Error(access.message)
    redirect(access.status === 401 ? '/account/login' : '/admin')
  }

  const { id } = await params
  const supabaseAdmin = createAdminClient()
  const { data: invoice, error } = await supabaseAdmin
    .from('invoices')
    .select('*')
    .eq('id', id)
    .maybeSingle()
  if (error) {
    console.error('Invoice details load failed:', error)
    throw new Error('Could not load this invoice.')
  }
  if (!invoice) notFound()

  const { data: lines, error: linesError } = await supabaseAdmin
    .from('invoice_lines')
    .select('*')
    .eq('invoice_id', invoice.id)
    .order('line_number')
  if (linesError) {
    console.error('Invoice line items load failed:', linesError)
    throw new Error('Could not load invoice line items.')
  }

  let logoUrl: string | null = null
  const logoPath = getLogoPath(invoice.seller_snapshot)
  if (logoPath) {
    const { data, error: logoError } = await supabaseAdmin.storage
      .from('business-logos')
      .createSignedUrl(logoPath, 60 * 60)
    if (logoError) console.error('Invoice logo URL creation failed:', logoError)
    else logoUrl = data.signedUrl
  }

  return <InvoiceDetails invoice={invoice} lines={lines ?? []} logoUrl={logoUrl} />
}
