export type GstTotals = {
  taxable_value_paise: number
  cgst_paise: number
  sgst_paise: number
  igst_paise: number
  total_tax_paise: number
  total_paise: number
}

type GstLineTotals = Pick<
  GstTotals,
  'taxable_value_paise' | 'cgst_paise' | 'sgst_paise' | 'igst_paise' | 'total_paise'
>

export function addGstTotals(target: GstTotals, line: GstLineTotals, sign: 1 | -1) {
  target.taxable_value_paise += sign * line.taxable_value_paise
  target.cgst_paise += sign * line.cgst_paise
  target.sgst_paise += sign * line.sgst_paise
  target.igst_paise += sign * line.igst_paise
  target.total_tax_paise += sign * (line.cgst_paise + line.sgst_paise + line.igst_paise)
  target.total_paise += sign * line.total_paise

  const amounts = [
    target.taxable_value_paise,
    target.cgst_paise,
    target.sgst_paise,
    target.igst_paise,
    target.total_tax_paise,
    target.total_paise,
  ]
  if (amounts.some((amount) => !Number.isSafeInteger(amount))) {
    throw new RangeError('GST report totals exceed the supported safe integer range.')
  }
}
