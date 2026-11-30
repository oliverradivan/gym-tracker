import { formatDuration } from '../utils/duration'

export function getPaceSecondsPerKm(point) {
  const duration = Number(point?.duration_seconds)
  const distance = Number(point?.distance_km)
  if (
    !Number.isFinite(duration) ||
    duration <= 0 ||
    !Number.isFinite(distance) ||
    distance <= 0
  ) {
    return null
  }
  return duration / distance
}

export function formatPace(secondsPerKm) {
  const pace = Number(secondsPerKm)
  return Number.isFinite(pace) && pace > 0
    ? `${formatDuration(Math.round(pace))} min/km`
    : '–'
}

export function getBestPacePoint(progress, isCardio) {
  if (!isCardio) return null

  return (progress || []).reduce((best, point, index) => {
    const pace = getPaceSecondsPerKm(point)
    if (pace === null) return best
    if (!best || pace < best.pace) return { pace, index }
    return best
  }, null)
}
