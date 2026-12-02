import { NextResponse } from 'next/server'
import { checkAdminAccess } from '@/lib/admin/authorization'
import { createAdminClient } from '@/lib/supabase/admin'

export async function GET() {
  const access = await checkAdminAccess('staff')
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status })
  }

  const { count, error } = await createAdminClient()
    .from('refunds')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'requested')

  if (error) {
    console.error('Admin pending refund count load failed:', error)
    return NextResponse.json({ error: 'Could not load pending refund count.' }, { status: 500 })
  }

  return NextResponse.json({ pending_count: count ?? 0 })
}
