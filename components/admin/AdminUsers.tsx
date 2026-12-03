'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { DataTable, EmptyState, Skeleton } from '@/components/admin/AdminPrimitives'
import { requiresAdminPassword, type AdminRole } from '@/lib/admin/admin-user-policy'
import { fetchAdminMutation } from '@/lib/admin/admin-toast'

type AdminUser = {
  id: string
  full_name: string | null
  email: string
  admin_role: AdminRole
  is_active: boolean
  created_at: string
  last_active_at: string | null
}

type PendingChange = {
  user: AdminUser
  role: AdminRole
  is_active: boolean
  passwordRequired: boolean
}

function administratorName(user: AdminUser) {
  return user.full_name?.trim() || user.email || 'Administrator'
}

function formatLastActive(value: string | null) {
  if (!value) return 'Never'
  const date = new Date(value)
  if (Number.isNaN(date.valueOf())) return 'Unavailable'
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(date)
}

export default function AdminUsers({ currentUserId }: { currentUserId: string }) {
  const [users, setUsers] = useState<AdminUser[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [pendingChange, setPendingChange] = useState<PendingChange | null>(null)
  const [password, setPassword] = useState('')
  const [grantEmail, setGrantEmail] = useState('')
  const [grantRole, setGrantRole] = useState<AdminRole>('owner')
  const [grantPassword, setGrantPassword] = useState('')
  const [granting, setGranting] = useState(false)
  const [grantError, setGrantError] = useState('')
  const [grantMessage, setGrantMessage] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/admin/users', { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        const result = await response.json() as { users?: AdminUser[]; error?: string }
        if (!response.ok || !result.users) throw new Error(result.error || 'Could not load administrator accounts.')
        setUsers(result.users)
      })
      .catch((loadError: unknown) => {
        if (!controller.signal.aborted) setError(loadError instanceof Error ? loadError.message : 'Could not load administrator accounts.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [])

  function requestChange(user: AdminUser, role: AdminRole, isActive: boolean) {
    setError('')
    setPassword('')
    setPendingChange({
      user,
      role,
      is_active: isActive,
      passwordRequired: requiresAdminPassword(user.admin_role, user.is_active, role, isActive),
    })
  }

  async function confirmChange(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!pendingChange) return

    const roleChanged = pendingChange.role !== pendingChange.user.admin_role
    const userName = administratorName(pendingChange.user)
    setSaving(true)
    setError('')
    try {
      const response = await fetchAdminMutation('/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: pendingChange.user.id,
          ...(pendingChange.role !== pendingChange.user.admin_role
            ? { role: pendingChange.role }
            : { is_active: pendingChange.is_active }),
          ...(pendingChange.passwordRequired ? { password } : {}),
        }),
      }, {
        title: roleChanged
          ? 'Administrator role updated'
          : pendingChange.is_active ? 'Administrator activated' : 'Administrator deactivated',
        description: roleChanged
          ? `${userName} now has ${pendingChange.role === 'owner' ? 'Owner' : 'Staff'} access.`
          : `${userName}'s account is now ${pendingChange.is_active ? 'active' : 'inactive'}.`,
      })
      const result = await response.json() as {
        role?: AdminRole
        is_active?: boolean
        error?: string
      }
      if (!response.ok || !result.role || typeof result.is_active !== 'boolean') {
        throw new Error(result.error || 'Could not update this administrator account.')
      }
      const updatedRole = result.role
      const updatedIsActive = result.is_active
      setUsers((current) => current.map((user) => user.id === pendingChange.user.id
        ? { ...user, admin_role: updatedRole, is_active: updatedIsActive }
        : user))
      setPendingChange(null)
      setPassword('')
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Could not update this administrator account.')
    } finally {
      setSaving(false)
    }
  }

  async function grantAccess(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setGranting(true)
    setGrantError('')
    setGrantMessage('')
    try {
      const response = await fetchAdminMutation('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: grantEmail, role: grantRole, password: grantPassword }),
      }, {
        title: 'Administrator access granted',
        description: `${grantEmail} was granted ${grantRole === 'owner' ? 'Owner' : 'Staff'} access.`,
      })
      const result = await response.json() as { user?: AdminUser; error?: string }
      if (!response.ok || !result.user) {
        throw new Error(result.error || 'Could not grant administrator access.')
      }
      const grantedUser = result.user
      setUsers((current) => [...current.filter((user) => user.id !== grantedUser.id), grantedUser]
        .sort((left, right) => left.created_at.localeCompare(right.created_at)))
      setGrantEmail('')
      setGrantPassword('')
      setGrantRole('owner')
      setGrantMessage(`${administratorName(grantedUser)} now has ${grantedUser.admin_role === 'owner' ? 'Owner' : 'Staff'} access.`)
    } catch (grantFailure) {
      setGrantError(grantFailure instanceof Error ? grantFailure.message : 'Could not grant administrator access.')
    } finally {
      setGranting(false)
    }
  }

  const affectedName = pendingChange ? administratorName(pendingChange.user) : ''
  const isPromotion = Boolean(
    pendingChange &&
    pendingChange.role === 'owner' &&
    pendingChange.user.admin_role !== 'owner'
  )
  const isDeactivation = Boolean(pendingChange && pendingChange.user.is_active && !pendingChange.is_active)

  return (
    <div className="space-y-4">
      <p className="rounded-lg border border-[#DDE5DE] bg-white p-4 text-sm leading-6 text-slate-700">
        This tab only changes administrator roles and access. To reset a password, use the{' '}
        <Link href="/account/reset-password" className="font-semibold text-[#1F4D3A] underline underline-offset-2">
          Forgot password page
        </Link>
        . You can grant access only to someone who already has a FreshRide account; invitations and account creation are not available here. Owner access includes full access to GST settings, invoices, and reports.
      </p>
      {error && !pendingChange && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <section className="rounded-xl border border-[#E2E9E4] bg-white p-4 sm:p-5">
        <h2 className="text-base font-semibold text-[#183628]">Grant access to an existing user</h2>
        <p className="mt-1 text-sm leading-6 text-slate-600">Enter the email address on their FreshRide account and confirm with your password.</p>
        <form onSubmit={(event) => void grantAccess(event)} className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <label className="block min-w-0 text-sm font-medium text-slate-700">
            User email
            <input
              type="email"
              autoComplete="email"
              required
              value={grantEmail}
              onChange={(event) => setGrantEmail(event.target.value)}
              className="mt-1.5 block min-h-11 w-full min-w-0 rounded-lg border border-[#DDE5DE] px-3 text-sm outline-none focus:border-[#2F6B52] focus:ring-2 focus:ring-[#2F6B52]/15"
            />
          </label>
          <label className="block min-w-0 text-sm font-medium text-slate-700">
            Administrator role
            <select
              value={grantRole}
              onChange={(event) => setGrantRole(event.target.value as AdminRole)}
              className="mt-1.5 block min-h-11 w-full min-w-0 rounded-lg border border-[#DDE5DE] bg-white px-3 text-sm capitalize outline-none focus:border-[#2F6B52] focus:ring-2 focus:ring-[#2F6B52]/15"
            >
              <option value="owner">Owner</option>
              <option value="staff">Staff</option>
            </select>
          </label>
          <label className="block min-w-0 text-sm font-medium text-slate-700 md:col-span-2">
            Your password
            <input
              type="password"
              autoComplete="current-password"
              required
              value={grantPassword}
              onChange={(event) => setGrantPassword(event.target.value)}
              className="mt-1.5 block min-h-11 w-full min-w-0 rounded-lg border border-[#DDE5DE] px-3 text-sm outline-none focus:border-[#2F6B52] focus:ring-2 focus:ring-[#2F6B52]/15 md:max-w-md"
            />
          </label>
          {grantError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 md:col-span-2">{grantError}</p>}
          {grantMessage && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 md:col-span-2">{grantMessage}</p>}
          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={granting || !grantEmail.trim() || !grantPassword}
              className="min-h-11 w-full rounded-lg bg-[#1F4D3A] px-4 text-sm font-semibold text-white hover:bg-[#173c2c] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
            >
              {granting ? 'Granting access…' : `Grant ${grantRole === 'owner' ? 'Owner' : 'Staff'} access`}
            </button>
          </div>
        </form>
      </section>

      {loading ? (
        <div className="space-y-3 rounded-xl border border-[#E2E9E4] bg-white p-4" aria-label="Loading administrator users">
          {Array.from({ length: 3 }, (_, index) => <Skeleton key={index} className="h-10 w-full" />)}
        </div>
      ) : error && users.length === 0 ? null : users.length === 0 ? (
        <EmptyState title="No administrator accounts found" description="Administrator accounts will appear here when they are enabled." />
      ) : (
        <DataTable caption="Administrator role management" headers={['Administrator', 'Email', 'Current role', 'Status', 'Last active', 'Change role', 'Access']}>
          {users.map((user) => {
            const isSelf = user.id === currentUserId
            const controlsDisabled = isSelf || saving
            const disabledTitle = isSelf ? "You can't change your own role." : undefined
            return (
              <tr key={user.id} className={!user.is_active ? 'bg-slate-50 text-slate-500' : undefined}>
                <td className="px-4 py-3 font-medium text-[#183628]">
                  {administratorName(user)}
                  {isSelf && <span className="ml-2 rounded-full bg-[#E8EFEA] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#1F4D3A]">You</span>}
                </td>
                <td className="px-4 py-3">{user.email || 'Unavailable'}</td>
                <td className="px-4 py-3"><span className="capitalize">{user.admin_role}</span></td>
                <td className="px-4 py-3">
                  <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                    user.is_active ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-200 text-slate-700'
                  }`}>
                    {user.is_active ? 'Active' : 'Deactivated'}
                  </span>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-sm">{formatLastActive(user.last_active_at)}</td>
                <td className="px-4 py-3">
                  <span title={disabledTitle}>
                    <select
                      aria-label={`Role for ${administratorName(user)}`}
                      value={user.admin_role}
                      disabled={controlsDisabled}
                      onChange={(event) => requestChange(user, event.target.value as AdminRole, user.is_active)}
                      className="min-h-10 rounded-lg border border-[#DDE5DE] bg-white px-3 text-sm capitalize outline-none focus:border-[#2F6B52] focus:ring-2 focus:ring-[#2F6B52]/15 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <option value="owner">Owner</option>
                      <option value="staff">Staff</option>
                    </select>
                  </span>
                </td>
                <td className="px-4 py-3">
                  <span title={disabledTitle}>
                    <button
                      type="button"
                      disabled={controlsDisabled}
                      onClick={() => requestChange(user, user.admin_role, !user.is_active)}
                      className={`min-h-10 rounded-lg border px-3 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 ${
                        user.is_active
                          ? 'border-red-200 text-red-700 hover:bg-red-50'
                          : 'border-[#CBD7CE] text-[#1F4D3A] hover:bg-[#F3F7F4]'
                      }`}
                    >
                      {user.is_active ? 'Deactivate' : 'Reactivate'}
                    </button>
                  </span>
                </td>
              </tr>
            )
          })}
        </DataTable>
      )}

      {pendingChange && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-change-title"
            className="w-full max-w-lg rounded-xl bg-white p-5 shadow-2xl sm:p-6"
          >
            <h2 id="admin-change-title" className="text-lg font-semibold text-[#183628]">Confirm administrator change</h2>
            <form onSubmit={(event) => void confirmChange(event)} className="mt-3">
              <p className="text-sm leading-6 text-slate-700">
                {pendingChange.role !== pendingChange.user.admin_role
                  ? `Change ${affectedName} from ${pendingChange.user.admin_role === 'owner' ? 'Owner' : 'Staff'} to ${pendingChange.role === 'owner' ? 'Owner' : 'Staff'}?`
                  : isDeactivation
                    ? `Deactivate ${affectedName}? They will lose administrator access immediately.`
                    : `Reactivate ${affectedName}? They will regain administrator access as ${pendingChange.role === 'owner' ? 'Owner' : 'Staff'}.`}
              </p>
              {isPromotion && (
                <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm font-medium text-amber-900">
                  This gives full access to GST settings, invoices, and reports.
                </p>
              )}
              {pendingChange.passwordRequired && (
                <label className="mt-4 block text-sm font-medium text-slate-700">
                  Re-enter your password to confirm
                  <input
                    type="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="mt-1.5 min-h-11 w-full rounded-lg border border-[#DDE5DE] px-3 text-sm outline-none focus:border-[#2F6B52] focus:ring-2 focus:ring-[#2F6B52]/15"
                  />
                </label>
              )}
              {error && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
              <div className="mt-5 flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => { setPendingChange(null); setPassword('') }}
                  className="min-h-10 rounded-lg border border-[#CBD7CE] px-4 text-sm font-medium text-[#1F4D3A] hover:bg-[#F3F7F4] disabled:opacity-60"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || (pendingChange.passwordRequired && !password)}
                  className="min-h-10 rounded-lg bg-[#1F4D3A] px-4 text-sm font-semibold text-white hover:bg-[#173c2c] disabled:opacity-60"
                >
                  {saving ? 'Saving…' : 'Confirm change'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  )
}
