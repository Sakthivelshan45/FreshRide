const SMALL_NUMBER_WORDS = [
  'Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen',
]
const TENS_WORDS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']

export function toPaise(value: number | string): number {
  const text = String(value).trim()
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text)
  if (!match) throw new RangeError('Money amount must have no more than two decimal places.')

  const whole = BigInt(match[1])
  const fractional = BigInt((match[2] ?? '').padEnd(2, '0') || '0')
  const paise = whole * BigInt(100) + fractional
  if (paise > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError('Money amount exceeds the supported safe integer range.')
  }
  return Number(paise)
}

export function paiseToRupees(paise: number): number {
  if (!Number.isSafeInteger(paise) || paise < 0) {
    throw new RangeError('Amount in paise must be a non-negative safe integer.')
  }
  return paise / 100
}

export function allocateProportionally(total: number, weights: number[]): number[] {
  if (!Number.isSafeInteger(total) || total < 0 || weights.some((weight) => !Number.isSafeInteger(weight) || weight < 0)) {
    throw new RangeError('Allocation values must be non-negative safe integers.')
  }
  if (weights.length === 0) {
    if (total === 0) return []
    throw new RangeError('Cannot allocate a positive amount without line items.')
  }

  const sum = weights.reduce((result, weight) => result + BigInt(weight), BigInt(0))
  if (BigInt(total) > sum) throw new RangeError('Discount cannot exceed the line item total.')
  if (sum === BigInt(0)) return weights.map(() => 0)

  const portions = weights.map((weight) => (BigInt(total) * BigInt(weight)) / sum)
  let remainder = BigInt(total) - portions.reduce((result, portion) => result + portion, BigInt(0))
  const ranked = weights
    .map((weight, index) => ({
      index,
      remainder: (BigInt(total) * BigInt(weight)) % sum,
    }))
    .sort((left, right) =>
      left.remainder === right.remainder
        ? left.index - right.index
        : left.remainder > right.remainder ? -1 : 1
    )

  for (let index = 0; remainder > BigInt(0); index += 1) {
    portions[ranked[index].index] += BigInt(1)
    remainder -= BigInt(1)
  }

  return portions.map(Number)
}

function belowThousandToWords(value: number): string {
  if (value < 20) return SMALL_NUMBER_WORDS[value]
  if (value < 100) {
    const remainder = value % 10
    return `${TENS_WORDS[Math.floor(value / 10)]}${remainder ? ` ${SMALL_NUMBER_WORDS[remainder]}` : ''}`
  }
  const remainder = value % 100
  return `${SMALL_NUMBER_WORDS[Math.floor(value / 100)]} Hundred${remainder ? ` ${belowThousandToWords(remainder)}` : ''}`
}

function numberToIndianWords(value: number): string {
  if (value < 1000) return belowThousandToWords(value)
  for (const [unit, name] of [[10000000, 'Crore'], [100000, 'Lakh'], [1000, 'Thousand']] as const) {
    if (value >= unit) {
      const higher = Math.floor(value / unit)
      const remainder = value % unit
      return `${numberToIndianWords(higher)} ${name}${remainder ? ` ${numberToIndianWords(remainder)}` : ''}`
    }
  }
  return belowThousandToWords(value)
}

export function amountInWords(totalPaise: number): string {
  if (!Number.isSafeInteger(totalPaise) || totalPaise < 0) {
    throw new RangeError('Total in paise must be a non-negative safe integer.')
  }
  const rupees = Math.floor(totalPaise / 100)
  const paise = totalPaise % 100
  const rupeeWords = numberToIndianWords(rupees)
  const paiseWords = paise ? ` and ${numberToIndianWords(paise)} Paise` : ''
  return `Rupees ${rupeeWords}${paiseWords} Only`
}
