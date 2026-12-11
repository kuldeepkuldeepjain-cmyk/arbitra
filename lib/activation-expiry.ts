export function getActivationMonths(amount: string | number | null | undefined): number {
  const value = Number(amount)
  if (value === 4999) return 12
  if (value === 2999) return 6
  if (value === 1999) return 3
  if (value === 999) return 1
  if (value >= 125000) return 12
  if (value >= 85000) return 6
  if (value >= 50000) return 3
  if (value >= 25000) return 1
  return 0
}

export function getActivationExpiryDate(
  startedAt: Date | string | null | undefined,
  amount: string | number | null | undefined,
): Date | null {
  const months = getActivationMonths(amount)
  if (!startedAt || months === 0) return null

  const start = new Date(startedAt)
  if (Number.isNaN(start.getTime())) return null

  const dayOfMonth = start.getUTCDate()
  const expiry = new Date(start)
  expiry.setUTCDate(1)
  expiry.setUTCMonth(expiry.getUTCMonth() + months)
  const lastDayOfExpiryMonth = new Date(Date.UTC(expiry.getUTCFullYear(), expiry.getUTCMonth() + 1, 0)).getUTCDate()
  expiry.setUTCDate(Math.min(dayOfMonth, lastDayOfExpiryMonth))
  return expiry
}

export function isActivationCurrentlyActive(
  isActivated: boolean,
  startedAt: Date | string | null | undefined,
  amount: string | number | null | undefined,
  now = new Date(),
): boolean {
  if (!isActivated) return false
  const expiry = getActivationExpiryDate(startedAt, amount)
  return expiry === null || expiry.getTime() > now.getTime()
}
