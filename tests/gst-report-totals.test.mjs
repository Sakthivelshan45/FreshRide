import assert from 'node:assert/strict'
import test from 'node:test'
import { addGstTotals } from '../lib/gst/report-totals.ts'

const line = {
  taxable_value_paise: 10000,
  cgst_paise: 900,
  sgst_paise: 900,
  igst_paise: 0,
  total_paise: 11800,
}

test('aggregates HSN rows without treating their labels as amounts', () => {
  const row = {
    hsn_code: '9404',
    rate_bps: 1800,
    taxable_value_paise: 0,
    cgst_paise: 0,
    sgst_paise: 0,
    igst_paise: 0,
    total_tax_paise: 0,
    total_paise: 0,
  }

  assert.doesNotThrow(() => addGstTotals(row, line, 1))
  assert.equal(row.taxable_value_paise, 10000)
  assert.equal(row.total_tax_paise, 1800)
  assert.equal(row.total_paise, 11800)
})

test('rejects totals beyond the safe integer range', () => {
  const totals = {
    taxable_value_paise: Number.MAX_SAFE_INTEGER,
    cgst_paise: 0,
    sgst_paise: 0,
    igst_paise: 0,
    total_tax_paise: 0,
    total_paise: 0,
  }

  assert.throws(() => addGstTotals(totals, { ...line, taxable_value_paise: 1 }, 1), RangeError)
})
