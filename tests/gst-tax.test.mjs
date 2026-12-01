import assert from 'node:assert/strict'
import test from 'node:test'
import { calculateTax } from '../lib/gst/tax.ts'

test('splits intra-state GST between CGST and SGST', () => {
  assert.deepEqual(
    calculateTax({
      amountPaise: 10000,
      gstRateBps: 1800,
      priceIncludesGst: false,
      isInterState: false,
    }),
    {
      taxableValuePaise: 10000,
      cgstPaise: 900,
      sgstPaise: 900,
      igstPaise: 0,
      totalTaxPaise: 1800,
      totalPaise: 11800,
    }
  )
})

test('uses IGST for inter-state supplies', () => {
  const result = calculateTax({
    amountPaise: 10000,
    gstRateBps: 1800,
    priceIncludesGst: false,
    isInterState: true,
  })

  assert.equal(result.igstPaise, 1800)
  assert.equal(result.cgstPaise + result.sgstPaise, 0)
})

test('extracts tax from an inclusive price without changing the amount due', () => {
  const result = calculateTax({
    amountPaise: 11800,
    gstRateBps: 1800,
    priceIncludesGst: true,
    isInterState: true,
  })

  assert.equal(result.taxableValuePaise, 10000)
  assert.equal(result.igstPaise, 1800)
  assert.equal(result.totalPaise, 11800)
})

test('rounds tax to the nearest paise and keeps the split total exact', () => {
  const result = calculateTax({
    amountPaise: 1,
    gstRateBps: 5000,
    priceIncludesGst: false,
    isInterState: false,
  })

  assert.equal(result.totalTaxPaise, 1)
  assert.equal(result.cgstPaise + result.sgstPaise, result.totalTaxPaise)
})

test('supports an explicit zero GST rate', () => {
  assert.deepEqual(
    calculateTax({
      amountPaise: 2500,
      gstRateBps: 0,
      priceIncludesGst: true,
      isInterState: false,
    }),
    {
      taxableValuePaise: 2500,
      cgstPaise: 0,
      sgstPaise: 0,
      igstPaise: 0,
      totalTaxPaise: 0,
      totalPaise: 2500,
    }
  )
})

test('rejects fractional paise and rates outside the supported range', () => {
  assert.throws(
    () => calculateTax({ amountPaise: 1.5, gstRateBps: 1800, priceIncludesGst: false, isInterState: false }),
    RangeError
  )
  assert.throws(
    () => calculateTax({ amountPaise: 100, gstRateBps: 10001, priceIncludesGst: false, isInterState: false }),
    RangeError
  )
  assert.throws(
    () => calculateTax({
      amountPaise: Number.MAX_SAFE_INTEGER,
      gstRateBps: 10000,
      priceIncludesGst: false,
      isInterState: false,
    }),
    RangeError
  )
})
