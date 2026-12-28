import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useAuth } from '../context/authContext'
import { useWorkouts } from '../context/WorkoutsContext'
import {
  getBestPacePoint,
  getPaceSecondsPerKm,
  parseProgressDate,
} from '../lib/progressSummary'
import { CARDIO_DISTANCES_KM } from '../lib/cardioDuration'
import { getCachedExercises } from '../lib/exerciseCache'
import CardioDistancePicker from '../components/CardioDistancePicker'
import {
  EXERCISE_CATEGORIES,
  getExerciseCategory,
  getExerciseCategoryColor,
} from '../utils/exerciseCategory'
import { sortExercisesByCategory } from '../utils/exerciseSorting'
import { useClickOutside } from '../hooks/useClickOutside'
import { useLocalStorageState } from '../hooks/useLocalStorageState'
import LoadingSpinner from '@/components/LoadingSpinner'
import ProgressChartPanel from './components/ProgressChartPanel'
import ProgressHistoryTable from './components/ProgressHistoryTable'
import ProgressSummary from './components/ProgressSummary'
import './progress.css'
import PageBackground from '../components/PageBackground'

const GRAPH_SCROLL_SETTING_KEY = 'workout-tracker-graph-scroll-enabled'
const METRICS = { volume: { label: 'Volume' }, weight: { label: 'Weight' }, reps: { label: 'Reps' } }

const formatDisplayDate = (date) => {
  const [year, month, day] = String(date || '').slice(0, 10).split('-')
  return year && month && day ? `${day}/${month}/${year}` : String(date || '')
}

const formatDateObject = (date) => formatDisplayDate(
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
)

function ProgressLoadingSkeleton({ category, exerciseName }) {
  const isCardio = category === EXERCISE_CATEGORIES.CARDIO

  return (
    <div
      className="progress-loading-layout"
      role="status"
      aria-label={`Loading progress for ${exerciseName}`}
      aria-busy="true"
    >
      <LoadingSpinner
        size={56}
        label="Make muscles, not excuses."
        showLabel
      />
      <div className="progress-summary" aria-hidden="true">
        {['summary-best', 'summary-change', 'summary-sessions'].map((item) => (
          <div key={item}>
            <span className="progress-skeleton progress-skeleton-label" />
            <span className="progress-skeleton progress-skeleton-value" />
          </div>
        ))}
      </div>

      {!isCardio && (
        <div className="metric-toggle progress-loading-metrics" aria-hidden="true">
          {['metric-volume', 'metric-weight', 'metric-reps'].map((item) => (
            <span className="progress-skeleton" key={item} />
          ))}
        </div>
      )}

      <div className="chart-box progress-chart-loading" aria-hidden="true">
        <div className="progress-chart-loading-plot">
          <div className="progress-chart-loading-grid">
            {Array.from({ length: 5 }, (_, index) => (
              <span key={index} />
            ))}
          </div>
          <div className="progress-chart-loading-bars">
            {[42, 68, 51, 82, 61, 93, 73, 55, 78].map((height, index) => (
              <span key={index} style={{ height: `${height}%` }} />
            ))}
          </div>
        </div>
        <div className="chart-footer">
          <span className="progress-skeleton progress-skeleton-legend" />
        </div>
      </div>

      <div
        className={`progress-table-loading${isCardio ? ' is-cardio' : ''}`}
        aria-hidden="true"
      >
        <div className="progress-table-loading-head">
          {(isCardio
            ? ['table-date', 'table-time', 'table-distance', 'table-pace', 'table-vs']
            : ['table-date', 'table-weight', 'table-reps', 'table-volume', 'table-vs']
          ).map((item) => (
            <span className="progress-skeleton" key={item} />
          ))}
        </div>
        {Array.from({ length: 4 }, (_, row) => (
          <div className="progress-table-loading-row" key={row}>
            {(isCardio
              ? ['table-date', 'table-time', 'table-distance', 'table-pace', 'table-vs']
              : ['table-date', 'table-weight', 'table-reps', 'table-volume', 'table-vs']
            ).map((item, index) => (
              <span className="progress-skeleton" key={`${item}-${index}`} />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

function ProgressPage() {
  const { user, session, authFetch } = useAuth()
  // `version` bumps whenever a workout is logged or deleted anywhere in the app.
  const { version, exerciseVersion } = useWorkouts()
  const { exerciseId } = useParams()

  const [exercises, setExercises] = useState([])
  const [selectedExerciseId, setSelectedExerciseId] = useState('')
  const [selectedDistanceKm, setSelectedDistanceKm] = useState(CARDIO_DISTANCES_KM[0])
  const [progress, setProgress] = useState([])
  const [progressError, setProgressError] = useState(false)
  const [progressRetry, setProgressRetry] = useState(0)
  const [selectedMetric, setSelectedMetric] = useState('volume')
  const [chartRange, setChartRange] = useState('all')
  const [loading, setLoading] = useState(true)
  const [isMobile, setIsMobile] = useState(() => (typeof window === 'undefined' ? false : window.matchMedia('(max-width: 640px)').matches))
  const [selectOpen, setSelectOpen] = useState(false)
  const selectRef = useRef(null)
  const triggerRef = useRef(null)
  const chartScrollRef = useRef(null)
  // Remembers which exercise's progress is on screen, so a background refetch
  // (after logging a workout) updates the chart without a spinner flash.
  const loadedExerciseRef = useRef('')
  const [chartScrollPosition, setChartScrollPosition] = useState(0)
  const [chartScrollMax, setChartScrollMax] = useState(0)
  const parallelProgressRef = useRef(null)

  useClickOutside(selectRef, () => setSelectOpen(false))

  useEffect(() => {
    const mediaQuery = window.matchMedia('(max-width: 640px)')
    const handler = (event) => setIsMobile(event.matches)
    mediaQuery.addEventListener('change', handler)
    return () => mediaQuery.removeEventListener('change', handler)
  }, [])

  const [graphScrollable] = useLocalStorageState(
    GRAPH_SCROLL_SETTING_KEY,
    () => window.matchMedia('(max-width: 640px)').matches
  )

  // Load exercises.
  useEffect(() => {
    let cancelled = false
    const loadExercises = async () => {
      if (!session || !user?.id) return
      try {
        setLoading(true)
        parallelProgressRef.current = null
        const progressPromise = exerciseId
          ? authFetch(`/workout-logs/progress?exercise_id=${exerciseId}`)
            .then(async (response) => {
              if (!response.ok) {
                throw new Error('Unable to load progress.')
              }
              return { progress: await response.json() }
            })
            .catch((error) => ({ error }))
          : null
        if (progressPromise) {
          parallelProgressRef.current = {
            exerciseId,
            session,
            version,
            promise: progressPromise,
          }
          setLoading(true)
        }

        const items = await getCachedExercises(user.id, async () => {
          const response = await authFetch('/exercises')
          if (!response.ok) throw new Error('Unable to load exercises.')
          const result = await response.json()
          return Array.isArray(result?.exercises) ? result.exercises : []
        })
        if (cancelled) return
        setExercises(items)
        const urlExercise = items.find((item) => String(item.id) === exerciseId)
        if (urlExercise) {
          setSelectedExerciseId(urlExercise.id)
          if (progressPromise) {
            const progressResult = await progressPromise
            if (cancelled) return
            if (progressResult.error) {
              console.error(progressResult.error)
              setProgress([])
              setProgressError(true)
            } else {
              loadedExerciseRef.current = urlExercise.id
              setProgressError(false)
              setProgress(
                Array.isArray(progressResult.progress?.progress)
                  ? progressResult.progress.progress
                  : []
              )
            }
          }
        } else {
          setSelectedExerciseId('')
          setProgress([])
          setProgressError(false)
        }
      } catch (error) {
        console.error(error)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    loadExercises()
    return () => { cancelled = true }
  }, [exerciseId, session, authFetch, exerciseVersion, user?.id, version])

  // Load progress for the selected exercise.
  useEffect(() => {
    let cancelled = false
    const loadProgress = async () => {
      if (!session || !selectedExerciseId) {
        loadedExerciseRef.current = ''
        setProgress([])
        setProgressError(false)
        const parallelRequest = parallelProgressRef.current
        if (
          !parallelRequest ||
          parallelRequest.exerciseId !== exerciseId ||
          parallelRequest.session !== session
        ) {
          setLoading(false)
        }
        return
      }
      const parallelRequest = parallelProgressRef.current
      if (
        parallelRequest?.exerciseId === selectedExerciseId &&
        parallelRequest.session === session &&
        parallelRequest.version === version
      ) {
        return
      }
      try {
        setProgressError(false)
        // Only show the spinner when switching to a different exercise.
        if (loadedExerciseRef.current !== selectedExerciseId || progressRetry > 0) {
          setLoading(true)
        }
        const response = await authFetch(`/workout-logs/progress?exercise_id=${selectedExerciseId}`)
        if (!response.ok) throw new Error('Unable to load progress.')
        const result = await response.json()
        if (!cancelled) {
          loadedExerciseRef.current = selectedExerciseId
          setProgressError(false)
          setProgress(Array.isArray(result?.progress) ? result.progress : [])
        }
      } catch (error) {
        console.error(error)
        if (!cancelled) setProgressError(true)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    loadProgress()
    return () => { cancelled = true }
  }, [exerciseId, selectedExerciseId, session, authFetch, version, progressRetry])

  const selectedExercise = exercises.find((exercise) => exercise.id === selectedExerciseId)
  const category = getExerciseCategory(selectedExercise)
  const chartStroke = getExerciseCategoryColor(category)
  const cardioDistanceOptions = useMemo(() => {
    const additionalDistances = [...new Set(
      progress
        .map((point) => Number(point.distance_km))
        .filter((distance) =>
          Number.isFinite(distance) &&
          distance > 0 &&
          !CARDIO_DISTANCES_KM.includes(distance)
        )
    )].sort((a, b) => a - b)
    const options = [...CARDIO_DISTANCES_KM, ...additionalDistances].map((distance) => ({
      value: distance,
      label: `${distance} km`,
    }))
    if (progress.some((point) => point.distance_km == null)) {
      options.push({ value: null, label: 'Unspecified' })
    }
    return options
  }, [progress])
  const displayedProgress = useMemo(
    () => category === EXERCISE_CATEGORIES.CARDIO
      ? progress.filter((point) =>
        selectedDistanceKm === null
          ? point.distance_km == null
          : Number(point.distance_km) === selectedDistanceKm
      )
      : progress,
    [category, progress, selectedDistanceKm]
  )

  // Sort dropdown options by category.
  const sortedExercises = useMemo(
    () => sortExercisesByCategory(exercises),
    [exercises]
  )

  const handleSelectExercise = (event, exerciseId) => {
    event.preventDefault()
    event.stopPropagation()
    setSelectedExerciseId(exerciseId)
    setSelectOpen(false)
    triggerRef.current?.focus()
  }

  // One starter exercise per category, so an empty page is one tap from a chart.
  const quickPicks = useMemo(() => {
    const seen = new Set()
    const picks = []
    for (const exercise of sortedExercises) {
      const pickCategory = getExerciseCategory(exercise)
      if (seen.has(pickCategory)) continue
      seen.add(pickCategory)
      picks.push({ exercise, category: pickCategory })
      if (picks.length === 4) break
    }
    return picks
  }, [sortedExercises])

  const chartMetric = category === EXERCISE_CATEGORIES.CARDIO ? 'pace_seconds_per_km' : selectedMetric
  const metricLabel = category === EXERCISE_CATEGORIES.CARDIO ? 'Pace (min/km)' : METRICS[chartMetric]?.label || 'Unknown'

  const bestPacePoint = useMemo(
    () => getBestPacePoint(displayedProgress, category === EXERCISE_CATEGORIES.CARDIO),
    [category, displayedProgress]
  )

  const chartData = useMemo(() => {
    return displayedProgress.flatMap((point, progressIndex) => {
      const rawValue = category === EXERCISE_CATEGORIES.CARDIO
        ? getPaceSecondsPerKm(point)
        : Number(point[chartMetric] || 0)
      const date = parseProgressDate(point.date)
      if (rawValue === null || !date) return []
      return {
        progressIndex,
        date,
        actualValue: rawValue,
      }
    })
  }, [displayedProgress, chartMetric, category])

  const chartDateRange = useMemo(() => {
    if (chartRange !== 'month') return null
    const latestDate = displayedProgress.reduce((latest, point) => {
      const date = parseProgressDate(point.date)
      return date && (!latest || date > latest) ? date : latest
    }, null)
    if (!latestDate) return null
    const startDate = new Date(latestDate)
    startDate.setDate(startDate.getDate() - 30)
    return { startDate, endDate: latestDate }
  }, [chartRange, displayedProgress])

  const visibleChartData = useMemo(() => {
    if (!chartDateRange) return chartData
    return chartData.filter(
      (point) => point.date >= chartDateRange.startDate && point.date <= chartDateRange.endDate
    )
  }, [chartData, chartDateRange])

  const autoScrollDenseHistory = chartRange === 'all' && chartData.length > 12
  const chartIsScrollable = autoScrollDenseHistory || (isMobile && graphScrollable)

  const bestPaceChartPoint = bestPacePoint
    ? visibleChartData.find((point) => point.progressIndex === bestPacePoint.index)
    : null

  useEffect(() => {
    const node = chartScrollRef.current
    if (!node || !chartIsScrollable) {
      setChartScrollPosition(0)
      setChartScrollMax(0)
      return
    }
    const syncScrollState = () => {
      const maxScroll = Math.max(0, node.scrollWidth - node.clientWidth)
      setChartScrollMax(maxScroll)
      setChartScrollPosition(Math.min(node.scrollLeft, maxScroll))
    }
    const handleScroll = () => setChartScrollPosition(node.scrollLeft)
    node.addEventListener('scroll', handleScroll, { passive: true })
    let resizeObserver = null
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(syncScrollState)
      resizeObserver.observe(node)
      if (node.firstElementChild) resizeObserver.observe(node.firstElementChild)
    }
    syncScrollState()
    const frame = requestAnimationFrame(syncScrollState)
    return () => {
      node.removeEventListener('scroll', handleScroll)
      if (resizeObserver) resizeObserver.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [chartIsScrollable, visibleChartData.length, chartMetric])

  const handleChartSliderChange = (event) => {
    const value = Number(event.target.value)
    if (chartScrollRef.current) chartScrollRef.current.scrollLeft = value
    setChartScrollPosition(value)
  }

  return (
     <PageBackground tone={selectedExercise ? category : undefined}>
      <div className={`progress-page ${category.toLowerCase()}`}>
       <main className={`progress-shell ${category.toLowerCase()}`}>
        <div className="progress-header">
          <div>
            <h1>Progress</h1>
          </div>
        </div>

        <label className="exercise-select-label">
          Exercise
          <div className="custom-select" ref={selectRef}>
            <button
              type="button"
              ref={triggerRef}
              aria-haspopup="listbox"
              aria-expanded={selectOpen}
              className={`custom-select-trigger ${category ? `select-${category.toLowerCase()}` : ''}`}
              onClick={() => setSelectOpen((prev) => !prev)}
            >
              <span>{selectedExercise ? selectedExercise.name : 'Pick a workout'}</span>
              <span className={`custom-select-arrow ${selectOpen ? 'open' : ''}`} aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M6 9l6 6 6-6" />
                </svg>
              </span>
            </button>
            {selectOpen && (
              <ul
                className="custom-select-list"
                role="listbox"
                aria-label="Exercises"
                onKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    setSelectOpen(false)
                    triggerRef.current?.focus()
                  }
                }}
              >
                {sortedExercises.map((exercise) => {
                  const optionCategory = getExerciseCategory(exercise)
                  return (
                    <li
                      key={exercise.id}
                      className={`custom-select-option option-${optionCategory.toLowerCase()}${exercise.id === selectedExerciseId ? ' selected' : ''}`}
                      role="option"
                      aria-selected={exercise.id === selectedExerciseId}
                      tabIndex={0}
                      onMouseDown={(event) => handleSelectExercise(event, exercise.id)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          handleSelectExercise(event, exercise.id)
                        }
                      }}
                    >
                      {exercise.name}
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </label>

        {loading && selectedExercise ? (
          <ProgressLoadingSkeleton
            category={category}
            exerciseName={selectedExercise.name}
          />
        ) : loading ? (
          <LoadingSpinner label="Make muscles, not excuses." showLabel />
        ) : progressError && selectedExercise ? (
          <div className="progress-error" role="alert">
            <p className="status-message">Unable to load progress</p>
            <button
              type="button"
              className="metric-toggle"
              onClick={() => {
                parallelProgressRef.current = null
                setProgressError(false)
                setLoading(true)
                setProgressRetry((current) => current + 1)
              }}
            >
              Retry
            </button>
          </div>
        ) : !selectedExercise ? (
          <div className="progress-empty">
            <p className="status-message">Choose an exercise to see your trend.</p>
            {quickPicks.length > 0 && (
              <div className="progress-chips" role="group" aria-label="Quick picks">
                {quickPicks.map(({ exercise, category: pickCategory }) => (
                  <button
                    key={exercise.id}
                    type="button"
                    className={`progress-chip option-${pickCategory.toLowerCase()}`}
                    onClick={() => setSelectedExerciseId(exercise.id)}
                  >
                    {exercise.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <>
            {category === EXERCISE_CATEGORIES.CARDIO && (
              <CardioDistancePicker
                options={cardioDistanceOptions}
                selectedValue={selectedDistanceKm}
                onSelect={setSelectedDistanceKm}
                getButtonAriaLabel={(label) => `Show ${label} progress`}
              />
            )}

            {displayedProgress.length === 0 ? (
              <p className="status-message">
                No progress data yet for {selectedExercise.name}
                {category === EXERCISE_CATEGORIES.CARDIO && selectedDistanceKm !== null
                  ? ` at ${selectedDistanceKm} km`
                  : ''}
                .
              </p>
            ) : (
              <>
            <ProgressSummary progress={displayedProgress} category={category} />

            {category !== EXERCISE_CATEGORIES.CARDIO && (
              <div className="metric-toggle" role="group" aria-label="Chart metric">
                {Object.entries(METRICS).map(([value, details]) => (
                  <button
                    key={value}
                    type="button"
                    className={selectedMetric === value ? 'active' : ''}
                    aria-pressed={selectedMetric === value}
                    aria-label={selectedMetric === value ? `Selected: ${details.label} metric` : `Select ${details.label} metric`}
                    onClick={() => setSelectedMetric(value)}
                  >
                    {details.label}
                  </button>
                ))}
              </div>
            )}

            <div className="metric-toggle chart-range-toggle" role="group" aria-label="Chart date range">
              <button
                type="button"
                className={chartRange === 'month' ? 'active' : ''}
                aria-pressed={chartRange === 'month'}
                onClick={() => setChartRange('month')}
              >
                Last month
              </button>
              <button
                type="button"
                className={chartRange === 'all' ? 'active' : ''}
                aria-pressed={chartRange === 'all'}
                onClick={() => setChartRange('all')}
              >
                All history
              </button>
            </div>
            {chartRange === 'month' && chartDateRange && (
              <p className="chart-range-caption" role="status">
                Most recent workout: {formatDateObject(chartDateRange.endDate)}
                {' · '}
                30 days before: {formatDateObject(chartDateRange.startDate)}
              </p>
            )}

            <ProgressChartPanel
              bestPaceChartPoint={bestPaceChartPoint}
              bestPacePoint={bestPacePoint}
              category={category}
              chartData={visibleChartData}
              chartDateRange={chartDateRange}
              chartMetric={chartMetric}
              chartRange={chartRange}
              chartScrollMax={chartScrollMax}
              chartScrollPosition={chartScrollPosition}
              chartScrollRef={chartScrollRef}
              chartStroke={chartStroke}
              graphScrollable={chartIsScrollable}
              handleChartSliderChange={handleChartSliderChange}
              isMobile={isMobile}
              metricLabel={metricLabel}
              progressLength={visibleChartData.length}
            />

            <ProgressHistoryTable
              category={category}
              formatDisplayDate={formatDisplayDate}
              progress={displayedProgress}
            />
              </>
            )}
          </>
        )}
       </main>
      </div>
     </PageBackground>
  )
}

export default ProgressPage
