export type TaxSplit = {
  taxableValuePaise: number
  cgstPaise: number
  sgstPaise: number
  igstPaise: number
  totalTaxPaise: number
  totalPaise: number
}

type CalculateTaxInput = {
  amountPaise: number
  gstRateBps: number
  priceIncludesGst: boolean
  isInterState: boolean
}

function assertInteger(value: number, label: string, maximum: number) {
  if (!Number.isSafeInteger(value) || value < 0 || value > maximum) {
    throw new RangeError(`${label} must be a non-negative safe integer within the supported range.`)
  }
}

function roundedRatio(numerator: bigint, denominator: bigint) {
  const result = (numerator + denominator / BigInt(2)) / denominator
  if (result > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError('Calculated tax exceeds the supported safe integer range.')
  }
  return Number(result)
}

export function calculateTax({
  amountPaise,
  gstRateBps,
  priceIncludesGst,
  isInterState,
}: CalculateTaxInput): TaxSplit {
  assertInteger(amountPaise, 'Amount in paise', Number.MAX_SAFE_INTEGER)
  assertInteger(gstRateBps, 'GST rate in basis points', 10000)

  const amount = BigInt(amountPaise)
  const rate = BigInt(gstRateBps)
  const basis = BigInt(10000)
  const taxableValuePaise = priceIncludesGst
    ? roundedRatio(amount * basis, basis + rate)
    : amountPaise
  const totalTaxPaise = priceIncludesGst
    ? amountPaise - taxableValuePaise
    : roundedRatio(amount * rate, basis)
  const totalPaise = priceIncludesGst ? amount : amount + BigInt(totalTaxPaise)
  if (totalPaise > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError('Calculated total exceeds the supported safe integer range.')
  }

  const cgstPaise = isInterState ? 0 : Math.floor(totalTaxPaise / 2)
  const sgstPaise = isInterState ? 0 : totalTaxPaise - cgstPaise
  const igstPaise = isInterState ? totalTaxPaise : 0

  return {
    taxableValuePaise,
    cgstPaise,
    sgstPaise,
    igstPaise,
    totalTaxPaise,
    totalPaise: Number(totalPaise),
  }
}
