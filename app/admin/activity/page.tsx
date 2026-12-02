import { redirect } from 'next/navigation'
import { DataTable, EmptyState } from '@/components/admin/AdminPrimitives'
import { checkAdminAccess } from '@/lib/admin/authorization'
import { createAdminClient } from '@/lib/supabase/admin'
import type { Json } from '@/types/database'

export const metadata = { title: 'Activity log | Admin' }

function objectValue(value: Json | undefined): { [key: string]: Json | undefined } {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value : {}
}

function textValue(value: Json | undefined) {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : ''
}

function titleCase(value: string) {
  return value
    .replace(/_/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function fieldLabel(value: string) {
  const labels: Record<string, string> = {
    answer: 'Answer',
    businessDescription: 'Business description',
    businessTitle: 'Business title',
    category: 'Category',
    contactTitle: 'Contact title',
    content: 'Testimonial',
    description: 'Description',
    email: 'Email',
    headline: 'Headline',
    hsn_code: 'HSN code',
    is_active: 'Active',
    max_uses: 'Usage limit',
    min_order: 'Minimum order',
    name: 'Name',
    phone: 'Phone',
    price: 'Price',
    product_name: 'Product',
    question: 'Question',
    rating: 'Rating',
    stock: 'Stock',
    type: 'Discount type',
    value: 'Discount',
    legal_business_name: 'Legal business name',
    trade_name: 'Trade name',
    gstin: 'GSTIN',
    pan: 'PAN',
    registered_address: 'Registered address',
    state_code: 'State',
    authorised_signatory_name: 'Authorised signatory',
    product_prices_include_gst: 'Product prices include GST',
    shipping_gst_rate_percent: 'Shipping GST rate',
    shipping_prices_include_gst: 'Shipping prices include GST',
    shipping_hsn_code: 'Shipping HSN code',
    standard_fee_paise: 'Standard shipping fee',
    free_shipping_threshold_paise: 'Free shipping threshold',
  }
  return labels[value] ?? titleCase(value)
}

function formatRupees(value: number) {
  return `₹${value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function formatActivityDetails(entry: {
  action: string
  entity_type: string
  details: Json
}) {
  const details = objectValue(entry.details)
  const fromStatus = textValue(details.from_status)
  const toStatus = textValue(details.to_status)
  const parts: string[] = []

  if (entry.entity_type === 'order') {
    parts.push(
      fromStatus && toStatus
        ? `Fulfillment: ${titleCase(fromStatus)} → ${titleCase(toStatus)}`
        : `Fulfillment set to ${titleCase(toStatus || entry.action)}`
    )
    const courier = textValue(details.courier_name)
    const tracking = textValue(details.tracking_number)
    if (courier) parts.push(`Courier: ${courier}`)
    if (tracking) parts.push(`Tracking: ${tracking}`)
  } else if (entry.entity_type === 'refund') {
    parts.push(
      fromStatus && toStatus
        ? `Refund status: ${titleCase(fromStatus)} → ${titleCase(toStatus)}`
        : `Refund ${titleCase(entry.action)}`
    )
    const orderId = textValue(details.order_id)
    if (orderId) parts.push(`Order: ${orderId}`)
  } else if (entry.entity_type === 'business_enquiry') {
    const status = textValue(details.status)
    const followUp = textValue(details.follow_up_at)
    if (status) parts.push(`Status: ${titleCase(status)}`)
    if (followUp) parts.push(`Follow-up: ${followUp}`)
    if (textValue(details.buyer_gstin)) parts.push('Buyer GSTIN updated')
  } else if (entry.entity_type === 'gst_settings') {
    const fields = details.fields
    const updatedFields = Array.isArray(fields)
      ? fields.filter((field): field is string => typeof field === 'string').map(fieldLabel)
      : []
    parts.push(updatedFields.length ? `Settings updated: ${updatedFields.join(', ')}` : 'GST settings updated')
  } else if (entry.entity_type === 'business_settings') {
    const storeName = textValue(details.store_name)
    if (storeName) parts.push(`Store name: ${storeName}`)
    const contactEmail = textValue(details.notification_email)
    if (contactEmail) parts.push(`Customer contact email: ${contactEmail}`)
    const whatsappNumber = textValue(details.whatsapp_number)
    if (whatsappNumber) parts.push(`WhatsApp: ${whatsappNumber}`)
    const rates = objectValue(details.shipping_rates)
    for (const key of ['standard_fee_paise', 'free_shipping_threshold_paise']) {
      const value = rates[key]
      if (typeof value === 'number') {
        parts.push(`${fieldLabel(key)}: ₹${(value / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)
      }
    }
  } else if (entry.entity_type === 'admin_user') {
    const affectedName = textValue(details.affected_admin_name)
    const affectedEmail = textValue(details.affected_admin_email)
    if (affectedName) parts.push(`Administrator: ${affectedName}${affectedEmail ? ` (${affectedEmail})` : ''}`)
    else if (affectedEmail) parts.push(`Administrator: ${affectedEmail}`)

    const oldRole = textValue(details.old_role)
    const newRole = textValue(details.new_role)
    if (oldRole && newRole && oldRole !== newRole) {
      parts.push(`Role: ${titleCase(oldRole)} → ${titleCase(newRole)}`)
    }

    const oldStatus = textValue(details.old_status)
    const newStatus = textValue(details.new_status)
    if (oldStatus && newStatus && oldStatus !== newStatus) {
      parts.push(`Status: ${titleCase(oldStatus)} → ${titleCase(newStatus)}`)
    }
    if (!parts.length) parts.push('Administrator access updated')
  } else if (entry.entity_type === 'invoice') {
    const number = textValue(details.invoice_number)
    parts.push(number ? `Invoice ${number} issued` : 'Invoice issued')
  } else if (entry.entity_type === 'credit_note') {
    const number = textValue(details.credit_note_number)
    parts.push(number ? `Credit note ${number} issued` : 'Credit note issued')
  } else if (entry.entity_type === 'product') {
    const name = textValue(details.product_name)
    if (name) parts.push(`Product: ${name}`)
    const category = textValue(details.category)
    if (category) parts.push(`Category: ${category}`)
    if (typeof details.price === 'number') parts.push(`Price: ${formatRupees(details.price)}`)
    if (typeof details.stock === 'number') parts.push(`Stock: ${details.stock}`)
    const hsn = textValue(details.hsn_code)
    if (hsn) parts.push(`HSN: ${hsn}`)
    if (typeof details.gst_rate_percent === 'number') parts.push(`GST: ${details.gst_rate_percent}%`)
    if (typeof details.is_active === 'boolean') parts.push(details.is_active ? 'Active' : 'Inactive')
  } else if (entry.entity_type === 'coupon') {
    const code = textValue(details.code)
    if (code) parts.push(`Code: ${code}`)
    const type = textValue(details.type)
    const value = details.value
    if (type && typeof value === 'number') {
      parts.push(`Discount: ${type === 'percent' ? `${value}%` : formatRupees(value)}`)
    }
    if (typeof details.min_order === 'number') parts.push(`Minimum order: ${formatRupees(details.min_order)}`)
    if (typeof details.max_uses === 'number') parts.push(`Usage limit: ${details.max_uses}`)
    const expiresAt = textValue(details.expires_at)
    if (expiresAt) {
      parts.push(`Expires: ${new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' }).format(new Date(expiresAt))}`)
    }
    if (typeof details.is_active === 'boolean') parts.push(details.is_active ? 'Active' : 'Inactive')
  } else if (entry.entity_type === 'site_content') {
    const contentType = textValue(details.content_type)
    const fields = details.fields
    const updatedFields = Array.isArray(fields)
      ? fields.filter((field): field is string => typeof field === 'string').map(fieldLabel)
      : []
    const subject = contentType ? titleCase(contentType) : 'Site content'
    parts.push(
      updatedFields.length
        ? `${subject} ${titleCase(entry.action)}: ${updatedFields.join(', ')}`
        : `${subject} ${titleCase(entry.action)}`
    )
  } else {
    for (const [key, value] of Object.entries(details)) {
      if (key === 'fields' && Array.isArray(value)) {
        const fields = value.filter((field): field is string => typeof field === 'string').map(fieldLabel)
        if (fields.length) parts.push(`Updated: ${fields.join(', ')}`)
      } else if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
        parts.push(`${fieldLabel(key)}: ${typeof value === 'boolean' ? (value ? 'Yes' : 'No') : textValue(value)}`)
      }
    }
  }

  return parts.length ? parts.join(' · ') : 'No additional details recorded'
}

export default async function ActivityPage() {
  const access = await checkAdminAccess('staff')
  if (!access.authorized) {
    if (access.status === 500) throw new Error(access.message)
    redirect(access.status === 401 ? '/account/login' : '/admin')
  }

  const supabaseAdmin = createAdminClient()
  let activityQuery = supabaseAdmin
    .from('admin_activity_log')
    .select('id, actor_id, action, entity_type, entity_id, details, created_at')
    .order('created_at', { ascending: false })
  if (access.role === 'staff') {
    activityQuery = activityQuery
      .neq('entity_type', 'gst_settings')
      .neq('entity_type', 'invoice')
      .neq('entity_type', 'credit_note')
  }
  const { data: entries, error } = await activityQuery.limit(200)
  if (error) {
    console.error('Admin activity log load failed:', error)
    throw new Error('Could not load the activity log.')
  }
  const actorIds = [...new Set(entries.flatMap((entry) => entry.actor_id ? [entry.actor_id] : []))]
  const { data: actors, error: actorsError } = actorIds.length
    ? await supabaseAdmin.from('profiles').select('id, full_name').in('id', actorIds)
    : { data: [], error: null }
  if (actorsError) {
    console.error('Activity log actor lookup failed:', actorsError)
    throw new Error('Could not load activity log users.')
  }
  const actorNames = new Map((actors ?? []).flatMap((actor) => actor.full_name ? [[actor.id, actor.full_name] as const] : []))
  const actorLookups = await Promise.all(actorIds.map(async (actorId) => {
    const { data, error: actorError } = await supabaseAdmin.auth.admin.getUserById(actorId)
    return {
      actorId,
      email: data.user?.email ?? '',
      metadataName: typeof data.user?.user_metadata?.full_name === 'string'
        ? data.user.user_metadata.full_name
        : '',
      error: actorError,
    }
  }))
  const failedActorLookup = actorLookups.find((actor) => actor.error)
  if (failedActorLookup) {
    console.error('Activity log administrator email lookup failed:', failedActorLookup.error)
    throw new Error('Could not load activity log administrator emails.')
  }
  const actorEmails = new Map(actorLookups.map((actor) => [actor.actorId, actor.email]))
  const actorMetadataNames = new Map(actorLookups.map((actor) => [actor.actorId, actor.metadataName]))

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-[#183628] sm:text-3xl">Activity log</h1>
        <p className="mt-1 text-sm text-slate-600">Recent changes made by administrators.</p>
      </header>
      {entries.length === 0 ? (
        <EmptyState title="No activity recorded yet" description="Order, invoice, refund, settings, and administrator access changes will be listed here." />
      ) : (
        <DataTable caption="Recent administrator activity" headers={['Time', 'Administrator', 'Email', 'Action', 'Record', 'Change details']}>
          {entries.map((entry) => (
            <tr key={entry.id}>
              <td className="whitespace-nowrap px-4 py-3">{new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(entry.created_at))}</td>
              <td className="px-4 py-3 font-medium">
                {entry.actor_id
                  ? actorNames.get(entry.actor_id) || actorMetadataNames.get(entry.actor_id) || 'Administrator'
                  : 'System'}
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                {entry.actor_id ? actorEmails.get(entry.actor_id) || 'Email unavailable' : '—'}
              </td>
              <td className="px-4 py-3 capitalize">{entry.action.replace(/_/g, ' ')}</td>
              <td className="px-4 py-3">
                <span className="font-medium">{titleCase(entry.entity_type)}</span>
                {entry.entity_id && <span className="mt-1 block max-w-48 break-all font-mono text-[10px] text-slate-500">{entry.entity_id}</span>}
              </td>
              <td className="max-w-lg px-4 py-3 text-xs leading-5 text-slate-700">{formatActivityDetails(entry)}</td>
            </tr>
          ))}
        </DataTable>
      )}
      {entries.length === 200 && <p className="text-xs text-slate-500">Showing the 200 most recent activity records.</p>}
    </div>
  )
}
