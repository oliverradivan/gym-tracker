export const EXERCISE_CATEGORIES = Object.freeze({
  PUSH: 'Push',
  PULL: 'Pull',
  LEG: 'Leg',
  CARDIO: 'Cardio',
  OTHER: 'Other',
})

const CATEGORY_COLOR_TOKENS = {
  [EXERCISE_CATEGORIES.PUSH]: 'push',
  [EXERCISE_CATEGORIES.PULL]: 'pull',
  [EXERCISE_CATEGORIES.LEG]: 'leg',
  [EXERCISE_CATEGORIES.CARDIO]: 'cardio',
  [EXERCISE_CATEGORIES.OTHER]: 'other',
}

export const CATEGORY_COLORS = Object.freeze(
  Object.fromEntries(
    Object.entries(CATEGORY_COLOR_TOKENS).map(([category, token]) => [
      category,
      `var(--exercise-category-${token})`,
    ])
  )
)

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
  const safeCategory = CATEGORY_COLOR_TOKENS[category]
    ? category
    : EXERCISE_CATEGORIES.OTHER
  return CATEGORY_COLORS[safeCategory]
}

export function getExerciseCategoryStyles(category) {
  const safeCategory = CATEGORY_COLOR_TOKENS[category]
    ? category
    : EXERCISE_CATEGORIES.OTHER
  const token = `--exercise-category-${CATEGORY_COLOR_TOKENS[safeCategory]}`

  return {
    '--exercise-category-color': `var(${token})`,
    '--exercise-category-background': `var(${token}-background)`,
    '--exercise-category-background-strong': `var(${token}-background-strong)`,
    '--exercise-category-border': `var(${token}-border)`,
    '--exercise-category-text': `var(${token}-text)`,
    '--exercise-category-icon': `var(${token}-icon)`,
  }
}

export function isDefaultCardioExercise(exercise) {
  return (
    String(exercise?.name ?? '').trim().toLowerCase() === 'cardio' &&
    getExerciseCategory(exercise) === EXERCISE_CATEGORIES.CARDIO
  )
}