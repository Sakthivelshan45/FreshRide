import assert from 'node:assert/strict'
import test from 'node:test'
import { isWithinReturnWindow } from '../lib/refunds/eligibility.ts'

const now = new Date('2026-03-08T12:00:00.000Z')

test('allows return requests through the final moment of the seven-day window', () => {
  assert.equal(isWithinReturnWindow('2026-03-01T12:00:00.000Z', now), true)
  assert.equal(isWithinReturnWindow('2026-03-01T12:00:00.001Z', now), true)
})

test('rejects missing, invalid, future, or expired delivery timestamps', () => {
  assert.equal(isWithinReturnWindow(null, now), false)
  assert.equal(isWithinReturnWindow('not-a-date', now), false)
  assert.equal(isWithinReturnWindow('2026-03-08T12:00:00.001Z', now), false)
  assert.equal(isWithinReturnWindow('2026-03-01T11:59:59.999Z', now), false)
})
