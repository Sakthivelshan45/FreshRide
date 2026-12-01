import { createClient } from '@/lib/supabase/server'
import { isActiveAdmin } from '@/lib/admin/admin-user-policy'

export type AdminRole = 'owner' | 'staff'

export type AdminAccess =
  | { authorized: true; userId: string; email: string; role: AdminRole }
  | { authorized: false; status: 401 | 403 | 500; message: string }

export async function checkAdminAccess(requiredRole: AdminRole = 'staff'): Promise<AdminAccess> {
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()

  if (authError) {
    console.error('Admin authorization authentication failed:', authError)
    return { authorized: false, status: 500, message: 'Could not verify admin access.' }
  }
  if (!user) return { authorized: false, status: 401, message: 'Unauthorized.' }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('is_admin, is_active, admin_role')
    .eq('id', user.id)
    .maybeSingle()

  if (profileError) {
    console.error('Admin authorization role lookup failed:', profileError)
    return { authorized: false, status: 500, message: 'Could not verify admin access.' }
  }
  if (!profile || !isActiveAdmin(profile)) {
    return {
      authorized: false,
      status: 403,
      message: profile?.is_admin ? 'This administrator account is deactivated.' : 'Forbidden.',
    }
  }

  const role = profile.admin_role ?? 'owner'
  if (requiredRole === 'owner' && role !== 'owner') {
    return { authorized: false, status: 403, message: 'Owner access is required.' }
  }

  return { authorized: true, userId: user.id, email: user.email ?? '', role }
}
