import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  clearExerciseCache,
  getCachedExercises,
  invalidateExerciseCache,
} from './exerciseCache'

afterEach(() => {
  clearExerciseCache()
})

describe('exercise list cache', () => {
  it('shares loaded data within one account but isolates other accounts', async () => {
    const userOneExercises = [{ id: 'one', name: 'Bench Press' }]
    const userTwoExercises = [{ id: 'two', name: 'Squat' }]
    const loadUserOne = vi.fn(async () => userOneExercises)
    const loadUserTwo = vi.fn(async () => userTwoExercises)

    await expect(getCachedExercises('user-1', loadUserOne))
      .resolves.toBe(userOneExercises)
    await expect(getCachedExercises('user-1', loadUserOne))
      .resolves.toBe(userOneExercises)
    await expect(getCachedExercises('user-2', loadUserTwo))
      .resolves.toBe(userTwoExercises)

    expect(loadUserOne).toHaveBeenCalledTimes(1)
    expect(loadUserTwo).toHaveBeenCalledTimes(1)
  })

  it('does not repopulate stale data after an exercise edit invalidates a request', async () => {
    let resolveOldList
    const loadOldList = vi.fn(() => new Promise((resolve) => {
      resolveOldList = resolve
    }))
    const staleRequest = getCachedExercises('user-1', loadOldList)
    await vi.waitFor(() => expect(loadOldList).toHaveBeenCalledOnce())

    invalidateExerciseCache('user-1')
    const updatedList = [{ id: 'exercise-1', name: 'Updated Press' }]
    await expect(getCachedExercises('user-1', async () => updatedList))
      .resolves.toBe(updatedList)

    resolveOldList([{ id: 'exercise-1', name: 'Old Press' }])
    await staleRequest
    await expect(getCachedExercises('user-1', vi.fn()))
      .resolves.toBe(updatedList)
  })

  it('reloads cleared account data after an account switch', async () => {
    const firstAccountList = [{ id: 'one' }]
    const loadFirstAccount = vi.fn(async () => firstAccountList)
    await getCachedExercises('user-1', loadFirstAccount)

    clearExerciseCache()

    const reloadedAccountList = [{ id: 'one', name: 'Fresh copy' }]
    await expect(getCachedExercises('user-1', async () => reloadedAccountList))
      .resolves.toBe(reloadedAccountList)
    expect(loadFirstAccount).toHaveBeenCalledOnce()
  })
})
