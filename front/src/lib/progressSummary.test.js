import { describe, expect, it } from 'vitest'
import {
  formatPace,
  getBestPacePoint,
  getPaceSecondsPerKm,
} from './progressSummary'

describe('cardio pace helpers', () => {
  it('returns no best point for non-cardio or empty history', () => {
    expect(getBestPacePoint([{ duration_seconds: 30, distance_km: 1 }], false)).toBeNull()
    expect(getBestPacePoint([], true)).toBeNull()
  })

  it('calculates and formats pace as minutes per kilometer', () => {
    expect(getPaceSecondsPerKm({ duration_seconds: 1500, distance_km: 5 })).toBe(300)
    expect(formatPace(300)).toBe('5:00 min/km')
  })

  it('ignores entries without valid distance and selects the fastest pace', () => {
    expect(
      getBestPacePoint(
        [
          { duration_seconds: 1800, distance_km: null },
          { duration_seconds: 0, distance_km: 1 },
          { duration_seconds: 1500, distance_km: 5 },
          { duration_seconds: 3000, distance_km: 10 },
        ],
        true
      )
    ).toEqual({ pace: 300, index: 2 })
  })
})
