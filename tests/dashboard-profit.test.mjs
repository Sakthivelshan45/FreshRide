import assert from 'node:assert/strict'
import test from 'node:test'
import { estimateGrossProfit } from '../lib/admin/dashboard-data.ts'

test('estimates gross profit after allocating the order discount across costed lines', () => {
  const result = estimateGrossProfit(
    { subtotal: 100, discount: 10 },
    [
      { variant_id: 'variant-a', quantity: 2, total_price: 60 },
      { variant_id: 'variant-b', quantity: 1, total_price: 40 },
    ],
    new Map([
      ['variant-a', 20],
      ['variant-b', 15],
    ])
  )

  assert.deepEqual(result, { profit: 35, costedUnits: 3, totalUnits: 3 })
})

test('reports only the portion with known costs rather than treating missing costs as zero', () => {
  const result = estimateGrossProfit(
    { subtotal: 100, discount: 0 },
    [
      { variant_id: 'variant-a', quantity: 1, total_price: 60 },
      { variant_id: null, quantity: 2, total_price: 40 },
    ],
    new Map([['variant-a', 25]])
  )

  assert.deepEqual(result, { profit: 35, costedUnits: 1, totalUnits: 3 })
})
