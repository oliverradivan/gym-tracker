export const EXERCISE_CATEGORIES = Object.freeze({
  PUSH: 'Push',
  PULL: 'Pull',
  LEG: 'Leg',
  CARDIO: 'Cardio',
  OTHER: 'Other',
})

export const CATEGORY_COLORS = {
  [EXERCISE_CATEGORIES.LEG]: '#b7791f',
  [EXERCISE_CATEGORIES.PUSH]: '#b91c1c',
  [EXERCISE_CATEGORIES.PULL]: '#1d4ed8',
  [EXERCISE_CATEGORIES.CARDIO]: '#39904d',
  [EXERCISE_CATEGORIES.OTHER]: '#64748b',
}

const CATEGORY_COLOR_TOKENS = {
  [EXERCISE_CATEGORIES.PUSH]: '--exercise-category-push',
  [EXERCISE_CATEGORIES.PULL]: '--exercise-category-pull',
  [EXERCISE_CATEGORIES.LEG]: '--exercise-category-leg',
  [EXERCISE_CATEGORIES.CARDIO]: '--exercise-category-cardio',
  [EXERCISE_CATEGORIES.OTHER]: '--exercise-category-other',
}

export function getExerciseCategory(exercise) {
  if (!exercise || typeof exercise !== 'object') {
    return EXERCISE_CATEGORIES.OTHER
  }

  const rawCategory =
    exercise.exercise_category ??
    exercise.category ??
    exercise.exerciseCategory

  const normalized =
    typeof rawCategory === 'string'
      ? rawCategory.trim().toLowerCase()
      : ''

  return (
    Object.values(EXERCISE_CATEGORIES).find(
      (allowed) => allowed.toLowerCase() === normalized
    ) ?? EXERCISE_CATEGORIES.OTHER
  )
}

export function getExerciseCategoryColor(category) {
  const token =
    CATEGORY_COLOR_TOKENS[category] ??
    CATEGORY_COLOR_TOKENS[EXERCISE_CATEGORIES.OTHER]
  return `var(${token})`
}

export function isDefaultCardioExercise(exercise) {
  return (
    String(exercise?.name ?? '').trim().toLowerCase() === 'cardio' &&
    getExerciseCategory(exercise) === EXERCISE_CATEGORIES.CARDIO
  )
}