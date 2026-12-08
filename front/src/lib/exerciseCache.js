const cachedExercises = new Map()
const pendingLoads = new Map()
const cacheRevisions = new Map()

function getRevision(userId) {
  return cacheRevisions.get(userId) || 0
}

export function getCachedExercises(userId, loadExercises) {
  if (!userId) {
    return Promise.reject(new Error('Cannot load exercises without a user.'))
  }

  if (cachedExercises.has(userId)) {
    return Promise.resolve(cachedExercises.get(userId))
  }

  const pending = pendingLoads.get(userId)
  if (pending) return pending

  const revision = getRevision(userId)
  const request = Promise.resolve()
    .then(loadExercises)
    .then((exercises) => {
      if (exercises === null) return null
      if (!Array.isArray(exercises)) {
        throw new Error('Exercise list response must be an array.')
      }
      if (getRevision(userId) === revision) {
        cachedExercises.set(userId, exercises)
      }
      return exercises
    })
    .finally(() => {
      if (pendingLoads.get(userId) === request) {
        pendingLoads.delete(userId)
      }
    })

  pendingLoads.set(userId, request)
  return request
}

export function invalidateExerciseCache(userId) {
  if (!userId) return
  cacheRevisions.set(userId, getRevision(userId) + 1)
  cachedExercises.delete(userId)
  pendingLoads.delete(userId)
}

export function clearExerciseCache() {
  const userIds = new Set([...cachedExercises.keys(), ...pendingLoads.keys()])
  for (const userId of userIds) {
    invalidateExerciseCache(userId)
  }
}
