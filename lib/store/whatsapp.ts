export function normalizeWhatsAppNumber(value: string): string | null {
  const digits = value.replace(/\D/g, '')
  if (digits.length === 10) return `91${digits}`
  if (digits.length >= 11 && digits.length <= 15) return digits
  return null
}
