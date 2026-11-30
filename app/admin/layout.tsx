import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import AdminSidebar from '@/components/admin/AdminSidebar'
import AdminTopBar from '@/components/admin/AdminTopBar'

async function loadLowStockProductCount(supabaseAdmin: ReturnType<typeof createAdminClient>) {
  const productIds = new Set<string>()
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabaseAdmin
      .from('product_variants')
      .select('product_id')
      .lte('stock', 10)
      .range(offset, offset + 999)

    if (error) {
      console.error('Admin low-stock alert count failed:', error)
      return null
    }

    for (const variant of data) productIds.add(variant.product_id)
    if (data.length < 1000) break
  }
  return productIds.size
}

function getMetadataAvatarUrl(userMetadata: unknown) {
  if (!userMetadata || typeof userMetadata !== 'object') return null
  const metadata = userMetadata as Record<string, unknown>
  const candidate = metadata.avatar_url ?? metadata.picture ?? metadata.photo_url
  if (typeof candidate !== 'string') return null

  try {
    const url = new URL(candidate)
    return url.protocol === 'https:' ? url.toString() : null
  } catch {
    return null
  }
}

async function loadAdminAvatarUrl(
  supabaseAdmin: ReturnType<typeof createAdminClient>,
  avatarPath: string | null,
  userMetadata: unknown
) {
  if (avatarPath) {
    const { data, error } = await supabaseAdmin
      .storage
      .from('profile-avatars')
      .createSignedUrl(avatarPath, 60 * 60)

    if (error) {
      console.error('Admin profile photo URL creation failed:', error)
    } else if (data.signedUrl) {
      return data.signedUrl
    }
  }

  return getMetadataAvatarUrl(userMetadata)
}

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/account/login')

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('is_admin, full_name, avatar_path')
    .eq('id', user.id)
    .single()

  if (profileError || !profile?.is_admin) redirect('/account')

  const supabaseAdmin = createAdminClient()
  const [
    pendingResult,
    enquiriesResult,
    lowStockProducts,
    adminAvatarUrl,
  ] = await Promise.all([
    supabaseAdmin.from('orders').select('id', { count: 'exact', head: true }).eq('fulfillment_status', 'pending'),
    supabaseAdmin.from('business_enquiries').select('id', { count: 'exact', head: true }).eq('status', 'new'),
    loadLowStockProductCount(supabaseAdmin),
    loadAdminAvatarUrl(supabaseAdmin, profile.avatar_path, user.user_metadata),
  ])

  if (pendingResult.error) console.error('Admin pending order alert count failed:', pendingResult.error)
  if (enquiriesResult.error) console.error('Admin new enquiry alert count failed:', enquiriesResult.error)

  const adminName =
    profile.full_name?.trim() ||
    (typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name.trim() : '') ||
    user.email?.split('@')[0] ||
    'Admin'

  return (
    <div className="min-h-screen bg-[#F6F8F6]">
      <AdminSidebar />
      <main className="min-h-screen min-w-0 pt-14 lg:ml-60 lg:pt-0">
        <AdminTopBar
          adminName={adminName}
          adminEmail={user.email ?? ''}
          adminAvatarUrl={adminAvatarUrl}
          pendingOrders={pendingResult.error ? null : pendingResult.count ?? 0}
          newEnquiries={enquiriesResult.error ? null : enquiriesResult.count ?? 0}
          lowStockProducts={lowStockProducts}
        />
        {children}
      </main>
    </div>
  )
}
