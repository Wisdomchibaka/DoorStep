export function whatsappDigits(value: unknown) {
  let digits = String(value || '').replace(/\D/g, '')
  if (digits.startsWith('00')) digits = digits.slice(2)
  if (digits.startsWith('0')) return '265' + digits.slice(1)
  if (digits.startsWith('265')) return digits
  if (digits.length === 9) return '265' + digits
  return digits
}
