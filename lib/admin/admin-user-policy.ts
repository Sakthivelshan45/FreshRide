export type AdminRole = 'owner' | 'staff'

export const ALLOW_OWNER_TO_MANAGE_OTHER_OWNERS = true

export type AdminAccountChange = {
  actorId: string
  actorRole: AdminRole
  targetId: string
  targetRole: AdminRole
  targetIsActive: boolean
  nextRole: AdminRole
  nextIsActive: boolean
  activeOwnerCount: number
}

export function isActiveAdmin(profile: { is_admin: boolean; is_active: boolean } | null | undefined) {
  return profile?.is_admin === true && profile.is_active === true
}

export function requiresAdminPassword(
  currentRole: AdminRole,
  currentIsActive: boolean,
  nextRole: AdminRole,
  nextIsActive: boolean
) {
  return (nextRole === 'owner' && currentRole !== 'owner') ||
    (currentIsActive && !nextIsActive)
}

export function evaluateAdminAccountChange(change: AdminAccountChange):
  | { allowed: true; passwordRequired: boolean }
  | { allowed: false; status: 403 | 409; message: string } {
  if (change.actorRole !== 'owner') {
    return { allowed: false, status: 403, message: 'Owner access is required to manage administrators.' }
  }
  if (change.actorId === change.targetId) {
    return { allowed: false, status: 409, message: 'You cannot change your own administrator account.' }
  }
  if (
    change.targetRole === 'owner' &&
    !ALLOW_OWNER_TO_MANAGE_OTHER_OWNERS
  ) {
    return { allowed: false, status: 403, message: 'You cannot change another Owner account.' }
  }
  if (change.targetRole === change.nextRole && change.targetIsActive === change.nextIsActive) {
    return { allowed: false, status: 409, message: 'No administrator account changes were requested.' }
  }
  if (
    change.targetRole === 'owner' &&
    change.targetIsActive &&
    (change.nextRole !== 'owner' || !change.nextIsActive) &&
    change.activeOwnerCount <= 1
  ) {
    return { allowed: false, status: 409, message: 'You cannot demote or deactivate the last active Owner.' }
  }

  return {
    allowed: true,
    passwordRequired: requiresAdminPassword(
      change.targetRole,
      change.targetIsActive,
      change.nextRole,
      change.nextIsActive
    ),
  }
}
