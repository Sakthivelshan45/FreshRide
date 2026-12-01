import assert from 'node:assert/strict'
import test from 'node:test'
import {
  evaluateAdminAccountChange,
  isActiveAdmin,
  requiresAdminPassword,
} from '../lib/admin/admin-user-policy.ts'

const baseChange = {
  actorId: 'owner-1',
  actorRole: 'owner',
  targetId: 'staff-1',
  targetRole: 'staff',
  targetIsActive: true,
  nextRole: 'staff',
  nextIsActive: true,
  activeOwnerCount: 2,
}

test('staff cannot manage administrator accounts', () => {
  assert.deepEqual(
    evaluateAdminAccountChange({ ...baseChange, actorRole: 'staff' }),
    {
      allowed: false,
      status: 403,
      message: 'Owner access is required to manage administrators.',
    }
  )
})

test('an Owner cannot change their own account', () => {
  assert.equal(
    evaluateAdminAccountChange({ ...baseChange, targetId: 'owner-1' }).status,
    409
  )
})

test('the last active Owner cannot be demoted or deactivated', () => {
  const lastOwner = { ...baseChange, targetRole: 'owner', activeOwnerCount: 1 }
  assert.equal(
    evaluateAdminAccountChange({ ...lastOwner, nextRole: 'staff' }).status,
    409
  )
  assert.equal(
    evaluateAdminAccountChange({ ...lastOwner, nextRole: 'owner', nextIsActive: false }).status,
    409
  )
})

test('promotion and deactivation require password re-entry', () => {
  assert.deepEqual(
    evaluateAdminAccountChange({ ...baseChange, nextRole: 'owner' }),
    { allowed: true, passwordRequired: true }
  )
  assert.deepEqual(
    evaluateAdminAccountChange({ ...baseChange, nextIsActive: false }),
    { allowed: true, passwordRequired: true }
  )
  assert.deepEqual(
    evaluateAdminAccountChange({ ...baseChange, targetRole: 'owner', activeOwnerCount: 2, nextRole: 'staff' }),
    { allowed: true, passwordRequired: false }
  )
  assert.equal(requiresAdminPassword('staff', false, 'staff', true), false)
})

test('inactive admin profiles do not authorize an admin session', () => {
  assert.equal(isActiveAdmin({ is_admin: true, is_active: true }), true)
  assert.equal(isActiveAdmin({ is_admin: true, is_active: false }), false)
  assert.equal(isActiveAdmin({ is_admin: false, is_active: true }), false)
})
