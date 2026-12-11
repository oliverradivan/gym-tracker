import { formatDuration } from '../utils/duration'

export function parseProgressDate(dateValue) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateValue || ''))
  if (!match) return null

  const [, year, month, day] = match
  const date = new Date(Number(year), Number(month) - 1, Number(day), 12)
  if (
    date.getFullYear() !== Number(year) ||
    date.getMonth() !== Number(month) - 1 ||
    date.getDate() !== Number(day)
  ) {
    return null
  }
  return date
}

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
