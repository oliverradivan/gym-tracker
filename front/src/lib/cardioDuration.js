import { toSeconds } from '../utils/duration'

export const CARDIO_DISTANCES_KM = [1, 2, 3, 5, 10, 15, 20, 25]

export function getValidCardioDuration(form) {
  const values = ['hours', 'minutes', 'seconds'].map((key) => {
    const rawValue = form[key] ?? 0
    const value = Number(rawValue)
    return { key, value, valid: Number.isInteger(value) && value >= 0 }
  })
  const minuteOrSecondInvalid = values.some(
    ({ key, value }) =>
      (key === 'minutes' || key === 'seconds') && value > 59
  )
  if (values.some((item) => !item.valid) || minuteOrSecondInvalid) return null

  const durationSeconds = toSeconds(form)
  return durationSeconds > 0 ? durationSeconds : null
}

export function getValidCardioDistanceKm(value) {
  const distance = Number(value)
  return CARDIO_DISTANCES_KM.includes(distance) ? distance : null
}
