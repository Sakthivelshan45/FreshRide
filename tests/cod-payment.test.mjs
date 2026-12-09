import assert from 'node:assert/strict'
import { test } from 'node:test'
import { canMarkCodOrderPaid } from '../lib/admin/cod-payment.ts'

const unpaidCodOrder = {
  payment_method: 'cod',
  status: 'created',
  fulfillment_status: 'pending',
}

test('allows an unpaid COD order to be marked paid', () => {
  assert.equal(canMarkCodOrderPaid(unpaidCodOrder), true)
})

test('rejects online orders and orders that are already paid or failed', () => {
  assert.equal(canMarkCodOrderPaid({ ...unpaidCodOrder, payment_method: 'razorpay' }), false)
  assert.equal(canMarkCodOrderPaid({ ...unpaidCodOrder, status: 'paid' }), false)
  assert.equal(canMarkCodOrderPaid({ ...unpaidCodOrder, status: 'failed' }), false)
})

test('rejects cancelled and refunded COD orders', () => {
  assert.equal(canMarkCodOrderPaid({ ...unpaidCodOrder, fulfillment_status: 'cancelled' }), false)
  assert.equal(canMarkCodOrderPaid({ ...unpaidCodOrder, fulfillment_status: 'refunded' }), false)
})
