import { NextResponse } from 'next/server'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { checkAdminAccess } from '@/lib/admin/authorization'
import { evaluateAdminAccountChange } from '@/lib/admin/admin-user-policy'
import { createAdminClient } from '@/lib/supabase/admin'
import type { Database } from '@/types/database'
import { z } from 'zod'

const changeSchema = z.object({
  user_id: z.string().uuid(),
  role: z.enum(['owner', 'staff']).optional(),
  is_active: z.boolean().optional(),
  password: z.string().max(256).optional(),
}).strict().refine(
  (change) => (change.role === undefined) !== (change.is_active === undefined),
  { message: 'Choose one administrator role or status change.' }
)

const grantSchema = z.object({
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  role: z.enum(['owner', 'staff']).default('owner'),
  password: z.string().min(1).max(256),
}).strict()

export async function GET() {
  const access = await checkAdminAccess('owner')
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status })
  }

  const supabaseAdmin = createAdminClient()
  const { data: profiles, error } = await supabaseAdmin
    .from('profiles')
    .select('id, full_name, admin_role, is_active, created_at')
    .eq('is_admin', true)
    .order('created_at', { ascending: true })
  if (error) {
    console.error('Admin users load failed:', error)
    return NextResponse.json({ error: 'Could not load administrator accounts.' }, { status: 500 })
  }

  const authUsers = new Map<string, { email: string; lastActiveAt: string | null }>()
  for (let page = 1; ; page += 1) {
    const { data, error: usersError } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 1000 })
    if (usersError) {
      console.error('Admin user email lookup failed:', usersError)
      return NextResponse.json({ error: 'Could not load administrator email addresses.' }, { status: 500 })
    }
    for (const user of data.users) {
      authUsers.set(user.id, { email: user.email ?? '', lastActiveAt: user.last_sign_in_at ?? null })
    }
    if (data.users.length < 1000) break
  }

  return NextResponse.json({
    users: profiles.map((profile) => ({
      ...profile,
      email: authUsers.get(profile.id)?.email ?? '',
      last_active_at: authUsers.get(profile.id)?.lastActiveAt ?? null,
      admin_role: profile.admin_role ?? 'owner',
    })),
  })
}

export async function POST(request: Request) {
  const access = await checkAdminAccess('owner')
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 })
  }
  const parsed = grantSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid administrator grant.' }, { status: 422 })
  }

  if (!access.email) {
    return NextResponse.json({ error: 'Could not verify your administrator email address.' }, { status: 422 })
  }
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!supabaseUrl || !anonKey) {
    console.error('Administrator password verification is missing Supabase configuration.')
    return NextResponse.json({ error: 'Could not verify your password.' }, { status: 500 })
  }
  const passwordClient = createSupabaseClient<Database>(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  })
  const { data: verified, error: passwordError } = await passwordClient.auth.signInWithPassword({
    email: access.email,
    password: parsed.data.password,
  })
  if (passwordError || verified.user?.id !== access.userId) {
    return NextResponse.json({ error: 'Password could not be verified. Please try again.' }, { status: 422 })
  }

  const supabaseAdmin = createAdminClient()
  const { data: actor, error: actorError } = await supabaseAdmin
    .from('profiles')
    .select('is_admin, is_active, admin_role')
    .eq('id', access.userId)
    .maybeSingle()
  if (actorError) {
    console.error('Administrator actor verification failed:', actorError)
    return NextResponse.json({ error: 'Could not verify Owner access.' }, { status: 500 })
  }
  if (!actor?.is_admin || !actor.is_active || (actor.admin_role ?? 'owner') !== 'owner') {
    return NextResponse.json({
      error: 'Your signed-in account is not an active Owner. Refresh the page or sign in with an Owner account.',
    }, { status: 403 })
  }

  let targetUserId: string | null = null
  let targetEmail = parsed.data.email
  let targetLastActiveAt: string | null = null
  for (let page = 1; ; page += 1) {
    const { data, error: usersError } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 1000 })
    if (usersError) {
      console.error('Existing user lookup failed:', usersError)
      return NextResponse.json({ error: 'Could not search registered users.' }, { status: 500 })
    }
    const match = data.users.find((user) => user.email?.trim().toLowerCase() === parsed.data.email)
    if (match) {
      targetUserId = match.id
      targetEmail = match.email ?? parsed.data.email
      targetLastActiveAt = match.last_sign_in_at ?? null
      break
    }
    if (data.users.length < 1000) break
  }
  if (!targetUserId) {
    return NextResponse.json({ error: 'No registered account was found with that email address.' }, { status: 404 })
  }

  const { data: targetProfile, error: profileError } = await supabaseAdmin
    .from('profiles')
    .select('id, full_name, created_at')
    .eq('id', targetUserId)
    .maybeSingle()
  if (profileError) {
    console.error('Existing user profile lookup failed:', profileError)
    return NextResponse.json({ error: 'Could not load the registered user profile.' }, { status: 500 })
  }
  if (!targetProfile) {
    return NextResponse.json({ error: 'This account does not have a FreshRide profile yet.' }, { status: 409 })
  }
  if (targetProfile.id === access.userId) {
    return NextResponse.json({ error: 'You cannot grant administrator access to your own account.' }, { status: 409 })
  }

  const { data: results, error: grantError } = await supabaseAdmin.rpc('grant_admin_access', {
    p_actor_id: access.userId,
    p_target_id: targetProfile.id,
    p_new_role: parsed.data.role,
  })
  if (grantError) {
    console.error('Administrator access grant failed:', grantError)
    return NextResponse.json({ error: 'Could not grant administrator access.' }, { status: 500 })
  }

  const result = results[0]
  if (!result) {
    console.error('Administrator access grant returned no result.')
    return NextResponse.json({ error: 'Could not confirm the administrator access grant.' }, { status: 500 })
  }
  const outcomeErrors: Record<string, { status: number; message: string }> = {
    forbidden: { status: 403, message: 'Owner access changed while processing. Refresh the page and try again.' },
    self_grant: { status: 409, message: 'You cannot grant administrator access to your own account.' },
    not_found: { status: 404, message: 'Registered user profile not found.' },
    already_admin: { status: 409, message: 'This user is already an administrator.' },
    invalid_role: { status: 422, message: 'Choose a valid administrator role.' },
  }
  const outcomeError = outcomeErrors[result.outcome]
  if (outcomeError) return NextResponse.json({ error: outcomeError.message }, { status: outcomeError.status })
  if (result.outcome !== 'granted' || !result.updated_admin_role || result.updated_is_active !== true) {
    console.error('Administrator access grant returned an unknown result:', result.outcome)
    return NextResponse.json({ error: 'Could not confirm the administrator access grant.' }, { status: 500 })
  }

  return NextResponse.json({
    success: true,
    user: {
      id: targetProfile.id,
      full_name: targetProfile.full_name,
      email: targetEmail,
      admin_role: result.updated_admin_role,
      is_active: result.updated_is_active,
      created_at: targetProfile.created_at,
      last_active_at: targetLastActiveAt,
    },
  })
}

export async function PATCH(request: Request) {
  const access = await checkAdminAccess('owner')
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 })
  }
  const parsed = changeSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid administrator change.' }, { status: 422 })
  }

  const supabaseAdmin = createAdminClient()
  const { data: actor, error: actorError } = await supabaseAdmin
    .from('profiles')
    .select('is_admin, is_active, admin_role')
    .eq('id', access.userId)
    .maybeSingle()
  if (actorError) {
    console.error('Administrator actor verification failed:', actorError)
    return NextResponse.json({ error: 'Could not verify Owner access.' }, { status: 500 })
  }
  if (
    !actor?.is_admin ||
    !actor.is_active ||
    (actor.admin_role ?? 'owner') !== 'owner'
  ) {
    return NextResponse.json({
      error: 'Your signed-in account is not an active Owner. Refresh the page or sign in with an Owner account.',
    }, { status: 403 })
  }

  const { data: target, error: targetError } = await supabaseAdmin
    .from('profiles')
    .select('id, full_name, admin_role, is_active')
    .eq('id', parsed.data.user_id)
    .eq('is_admin', true)
    .maybeSingle()
  if (targetError) {
    console.error('Administrator account lookup failed:', targetError)
    return NextResponse.json({ error: 'Could not load this administrator account.' }, { status: 500 })
  }
  if (!target) return NextResponse.json({ error: 'Administrator account not found.' }, { status: 404 })

  const targetRole = target.admin_role ?? 'owner'
  const nextRole = parsed.data.role ?? targetRole
  const nextIsActive = parsed.data.is_active ?? target.is_active
  const { count: activeOwnerCount, error: ownersError } = await supabaseAdmin
    .from('profiles')
    .select('id', { count: 'exact', head: true })
    .eq('is_admin', true)
    .eq('is_active', true)
    .or('admin_role.eq.owner,admin_role.is.null')
  if (ownersError) {
    console.error('Active Owner count lookup failed:', ownersError)
    return NextResponse.json({ error: 'Could not verify the active Owner accounts.' }, { status: 500 })
  }

  const evaluation = evaluateAdminAccountChange({
    actorId: access.userId,
    actorRole: access.role,
    targetId: target.id,
    targetRole,
    targetIsActive: target.is_active,
    nextRole,
    nextIsActive,
    activeOwnerCount: activeOwnerCount ?? 0,
  })
  if (!evaluation.allowed) {
    return NextResponse.json({ error: evaluation.message }, { status: evaluation.status })
  }

  if (evaluation.passwordRequired) {
    if (!parsed.data.password) {
      return NextResponse.json({ error: 'Re-enter your password to confirm this administrator change.' }, { status: 422 })
    }
    if (!access.email) {
      return NextResponse.json({ error: 'Could not verify your administrator email address.' }, { status: 422 })
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    if (!supabaseUrl || !anonKey) {
      console.error('Administrator password verification is missing Supabase configuration.')
      return NextResponse.json({ error: 'Could not verify your password.' }, { status: 500 })
    }
    const passwordClient = createSupabaseClient<Database>(supabaseUrl, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    })
    const { data: verified, error: passwordError } = await passwordClient.auth.signInWithPassword({
      email: access.email,
      password: parsed.data.password,
    })
    if (passwordError || verified.user?.id !== access.userId) {
      return NextResponse.json({ error: 'Password could not be verified. Please try again.' }, { status: 422 })
    }
  }

  const { data: results, error: changeError } = await supabaseAdmin.rpc('change_admin_account', {
    p_actor_id: access.userId,
    p_target_id: target.id,
    p_expected_role: targetRole,
    p_expected_is_active: target.is_active,
    p_new_role: nextRole,
    p_new_is_active: nextIsActive,
  })
  if (changeError) {
    console.error('Administrator account change failed:', changeError)
    return NextResponse.json({ error: 'Could not update this administrator account.' }, { status: 500 })
  }

  const result = results[0]
  if (!result) {
    console.error('Administrator account change returned no result.')
    return NextResponse.json({ error: 'Could not confirm the administrator account change.' }, { status: 500 })
  }
  const outcomeErrors: Record<string, { status: number; message: string }> = {
    forbidden: { status: 403, message: 'Owner access changed while processing. Refresh the page and try again.' },
    self_change: { status: 409, message: 'You cannot change your own administrator account.' },
    not_found: { status: 404, message: 'Administrator account not found.' },
    stale: { status: 409, message: 'This administrator account changed. Refresh and try again.' },
    unchanged: { status: 409, message: 'No administrator account changes were requested.' },
    last_owner: { status: 409, message: 'You cannot demote or deactivate the last active Owner.' },
    invalid_change: { status: 422, message: 'Choose a valid administrator role and status.' },
  }
  const outcomeError = outcomeErrors[result.outcome]
  if (outcomeError) return NextResponse.json({ error: outcomeError.message }, { status: outcomeError.status })
  if (result.outcome !== 'updated') {
    console.error('Administrator account change returned an unknown result:', result.outcome)
    return NextResponse.json({ error: 'Could not confirm the administrator account change.' }, { status: 500 })
  }

  return NextResponse.json({
    success: true,
    role: result.updated_admin_role,
    is_active: result.updated_is_active,
  })
}
