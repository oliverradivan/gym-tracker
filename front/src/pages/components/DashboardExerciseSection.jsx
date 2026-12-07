import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  getExerciseCategory,
  isDefaultCardioExercise,
} from '../../utils/exerciseCategory'
import { ExerciseCategoryIcon } from './ExerciseCategoryIcon'

const CATEGORY_LABELS = { Leg: 'Legs' }
const SEARCH_THRESHOLD = 12

export default function DashboardExerciseSection({
  exercises = [],
  sortedExercises = [],
  loading = false,
  loadError = '',
}) {
  const exerciseList = Array.isArray(exercises)
    ? exercises.filter((exercise) => !isDefaultCardioExercise(exercise))
    : []
  const sortedExerciseList = Array.isArray(sortedExercises)
    ? sortedExercises.filter(
        (exercise) =>
          exercise &&
          typeof exercise === 'object' &&
          !isDefaultCardioExercise(exercise)
      )
    : []
  const [query, setQuery] = useState('')
  const searchRef = useRef(null)

  const getSafeCategory = (exercise) => {
    if (!exercise || typeof exercise !== 'object') {
      return 'Other'
    }

    try {
      return getExerciseCategory(exercise) || 'Other'
    } catch {
      return exercise.category || 'Other'
    }
  }

  const hasCustomExercises = exerciseList.length > 0
  const normalizedQuery = query.trim().toLowerCase()
  const exerciseGroups = []
  sortedExerciseList
    .filter(
      (exercise) =>
        !normalizedQuery ||
        String(exercise.name ?? '').toLowerCase().includes(normalizedQuery)
    )
    .forEach((exercise) => {
      const category = getSafeCategory(exercise)
      let group = exerciseGroups.find((item) => item.category === category)
      if (!group) {
        group = { category, items: [] }
        exerciseGroups.push(group)
      }
      group.items.push(exercise)
    })

  return (
    <>
      <div className="dash-section-head dash-library-head">
        <div className="dash-library-title">
          <h2 id="dash-library-title" className="dash-section-title">
            Your exercises:
          </h2>
          <span className="dash-count">{exerciseList.length}</span>
        </div>

        {exerciseList.length > SEARCH_THRESHOLD && (
          <div className="dash-searchbar" role="search">
            <svg
              className="dash-searchbar-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="6.5" />
              <path d="m16 16 4 4" />
            </svg>
            <label htmlFor="exercise_search" className="dash-sr-only">
              Search exercises
            </label>
            <input
              id="exercise_search"
              ref={searchRef}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search exercises"
              autoComplete="off"
              enterKeyHint="search"
            />
            {query && (
              <button
                type="button"
                className="dash-searchbar-clear"
                aria-label="Clear search"
                onClick={() => {
                  setQuery('')
                  searchRef.current?.focus()
                }}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            )}
          </div>
        )}
      </div>

      <section
        className="dash-exercises"
        aria-labelledby="dash-library-title"
      >
        {loadError && (
          <p className="dash-load-error" role="alert">{loadError}</p>
        )}

        {!loading && !hasCustomExercises && !loadError && (
          <p className="dash-empty-note">
            Add exercises in the{' '}
            <Link to="/settings" state={{ activeTab: 'exercises' }}>
              Exercise Editor
            </Link>
            {' '}in Settings. Cardio is built in; when logging it, enter duration
            and distance instead of weight and reps.
          </p>
        )}

        <p className="dash-sr-only" role="status">
          {!loading && normalizedQuery
            ? `${exerciseGroups.reduce((count, group) => count + group.items.length, 0)} exercises found`
            : ''}
        </p>

        {loading ? (
          <p className="dash-empty-note" role="status">Loading exercises…</p>
        ) : exerciseGroups.length > 0 ? (
          exerciseGroups.map(({ category, items }) => (
            <div
              key={category}
              className="dash-group"
              data-background-category={category}
              role="group"
              aria-labelledby={`dash-group-${category}`}
            >
              <h3 id={`dash-group-${category}`} className="dash-group-title">
                <span
                  className="dash-calendar-legend-dot"
                  data-category={category}
                  aria-hidden="true"
                />
                {CATEGORY_LABELS[category] ?? category}
                <span className="dash-group-count">{items.length}</span>
              </h3>

              <div className="dash-rows dash-rows-grid">
                {items.map((exercise) => {
                  const name = exercise.name ?? 'Unnamed exercise'
                  return (
                    <div
                      key={exercise.id ?? exercise.name}
                      className={`dash-row dash-row-compact activity-row exercise-card ${
                        exercise.unit === 'km'
                          ? 'exercise-card--run'
                          : 'exercise-card--general'
                      }`}
                      data-category={category}
                    >
                      <span className="dash-row-tile" aria-hidden="true">
                        <ExerciseCategoryIcon category={category} />
                      </span>
                      <Link
                        to={`/progress/${exercise.id}`}
                        className="dash-row-title dash-row-link"
                      >
                        {name}
                      </Link>
                    </div>
                  )
                })}
              </div>
            </div>
          ))
        ) : (
          !loading &&
          exerciseList.length > 0 && (
            <p className="dash-empty-note">
              {`No exercises match “${query.trim()}”.`}
            </p>
          )
        )}
      </section>
    </>
  )
}
