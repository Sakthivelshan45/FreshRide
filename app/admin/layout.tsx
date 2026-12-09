import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import AdminSidebar from '@/components/admin/AdminSidebar'
import AdminTopBar from '@/components/admin/AdminTopBar'
import TeamChatDM from '@/components/admin/TeamChatDM'
import { AdminNotificationsProvider } from '@/components/admin/notifications/NotificationsProvider'
import type { AdminRole } from '@/lib/admin/authorization'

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

async function loadTeamAvatarUrls(
  supabaseAdmin: ReturnType<typeof createAdminClient>,
  currentUserId: string
) {
  const { data: profiles, error: profilesError } = await supabaseAdmin
    .from('profiles')
    .select('id, avatar_path')
    .eq('is_admin', true)
    .eq('is_active', true)
    .neq('id', currentUserId)
    .or('admin_role.in.(owner,staff),admin_role.is.null')

  if (profilesError) {
    console.error('Team chat avatar profiles could not be loaded:', profilesError)
    return {}
  }

  const signedUrls = await Promise.all((profiles ?? []).map(async (profile) => {
    if (!profile.avatar_path) return null
    const { data, error } = await supabaseAdmin
      .storage
      .from('profile-avatars')
      .createSignedUrl(profile.avatar_path, 60 * 60)

    if (error) {
      console.error(`Team chat avatar URL could not be created for ${profile.id}:`, error)
      return null
    }

    return [profile.id, data.signedUrl] as const
  }))

  const avatarUrls: Record<string, string> = {}
  for (const signedUrl of signedUrls) {
    if (signedUrl) avatarUrls[signedUrl[0]] = signedUrl[1]
  }
  return avatarUrls
}

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/account/login')

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('is_admin, is_active, admin_role, full_name, avatar_path')
    .eq('id', user.id)
    .single()

  if (profileError || !profile?.is_admin || !profile.is_active) redirect('/account')

  const supabaseAdmin = createAdminClient()
  const [
    pendingResult,
    enquiriesResult,
    refundsResult,
    adminAvatarUrl,
  ] = await Promise.all([
    supabaseAdmin.from('orders').select('id', { count: 'exact', head: true }).eq('fulfillment_status', 'pending'),
    supabaseAdmin.from('business_enquiries').select('id', { count: 'exact', head: true }).eq('status', 'new'),
    supabaseAdmin.from('refunds').select('id', { count: 'exact', head: true }).eq('status', 'requested'),
    loadAdminAvatarUrl(supabaseAdmin, profile.avatar_path, user.user_metadata),
  ])

  if (pendingResult.error) console.error('Admin pending order alert count failed:', pendingResult.error)
  if (enquiriesResult.error) console.error('Admin new enquiry alert count failed:', enquiriesResult.error)
  if (refundsResult.error) console.error('Admin pending refund alert count failed:', refundsResult.error)

  const adminName =
    profile.full_name?.trim() ||
    (typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name.trim() : '') ||
    user.email?.split('@')[0] ||
    'Admin'
  const adminRole: AdminRole = profile.admin_role ?? 'owner'
  const teamAvatarUrls = adminRole === 'owner' || adminRole === 'staff'
    ? await loadTeamAvatarUrls(supabaseAdmin, user.id)
    : {}

  return (
    <div className="min-h-screen bg-[#F4F7F5] font-sans">
      <AdminSidebar
        role={adminRole}
        pendingOrders={pendingResult.count ?? 0}
        newEnquiries={enquiriesResult.count ?? 0}
        pendingRefunds={refundsResult.count ?? 0}
      />
      <main className="min-h-screen min-w-0 pb-[88px] pt-14 lg:ml-60 lg:pt-0">
        <AdminNotificationsProvider>
          <AdminTopBar
            adminName={adminName}
            adminEmail={user.email ?? ''}
            adminAvatarUrl={adminAvatarUrl}
          />
          {children}
        </AdminNotificationsProvider>
      </main>
      {(adminRole === 'owner' || adminRole === 'staff') && <TeamChatDM avatarUrls={teamAvatarUrls} />}
    </div>
  )
}
