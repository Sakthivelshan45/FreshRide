const RETURN_WINDOW_MS = 7 * 24 * 60 * 60 * 1000

export function isWithinReturnWindow(deliveredAt: string | null, now = new Date()) {
  if (!deliveredAt) return false

  const deliveryTime = Date.parse(deliveredAt)
  const currentTime = now.getTime()
  return Number.isFinite(deliveryTime)
    && Number.isFinite(currentTime)
    && deliveryTime <= currentTime
    && currentTime - deliveryTime <= RETURN_WINDOW_MS
}
