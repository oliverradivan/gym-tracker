import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/authContext'
import { useWorkouts } from '../context/WorkoutsContext'
import {
  EXERCISE_CATEGORIES,
  getExerciseCategory,
} from '../utils/exerciseCategory'
import {
  CARDIO_DISTANCES_KM,
  getValidCardioDistanceKm,
  getValidCardioDuration,
} from '../lib/cardioDuration'
import { sortExercisesByCategory } from '../utils/exerciseSorting'
import { formatPace, getPaceSecondsPerKm } from '../lib/progressSummary'
import { getCachedExercises } from '../lib/exerciseCache'
import CardioDistancePicker from '../components/CardioDistancePicker'
import { useClickOutside } from '../hooks/useClickOutside'
import LoadingSpinner from '@/components/LoadingSpinner'
import './logworkout.css'
import PageBackground from '../components/PageBackground'
import LiquidGlassDefs from '../components/LiquidGlassDefs'

// Minimum time the spinner stays visible, so a very fast save doesn't just flash.
const MIN_SPINNER_MS = 450
const SUCCESS_BUTTON_FEEDBACK_MS = 600
const SUCCESS_REDIRECT_DELAY_MS = 1100
const PB_REDIRECT_DELAY_MS = 2300
const SUCCESS_MESSAGE = 'Workout saved!'
const PB_MESSAGE = 'Well done! New personal best!'

const getTodayKey = () => {
  const date = new Date()
  const offset = date.getTimezoneOffset() * 60000
  return new Date(date.getTime() - offset).toISOString().slice(0, 10)
}

const buildInitialForm = () => ({
  exercise_id: '',
  weight: '',
  reps: '',
  hours: '',
  minutes: '',
  seconds: '',
  distanceKm: '',
  date: getTodayKey(),
})

function LogWorkoutPage() {
  const location = useLocation()
  const [form, setForm] = useState(buildInitialForm)
  const [lastAppliedLocationKey, setLastAppliedLocationKey] = useState(null)
  const [exerciseOptions, setExerciseOptions] = useState([])
  const [message, setMessage] = useState('')
  const [selectOpen, setSelectOpen] = useState(false)
  const [savePhase, setSavePhase] = useState('idle')
  const [successFlashLocationKey, setSuccessFlashLocationKey] = useState(null)
  const [pbBurst, setPbBurst] = useState(null)
  const [newPersonalBestSaved, setNewPersonalBestSaved] = useState(false)
  const dateInputRef = useRef(null)
  const selectRef = useRef(null)
  const navigate = useNavigate()
  const { user, session, authFetch, setMessage: setGlobalMessage } = useAuth()
  const { addLog, exerciseVersion } = useWorkouts()
  const authFetchRef = useRef(authFetch)
  const saveActionRef = useRef(null)

  useEffect(() => {
    authFetchRef.current = authFetch
  }, [authFetch])

  useClickOutside(selectRef, () => setSelectOpen(false))

  useEffect(() => {
    if (successFlashLocationKey !== location.key) return undefined

    const timer = window.setTimeout(
      () => navigate('/history'),
      newPersonalBestSaved ? PB_REDIRECT_DELAY_MS : SUCCESS_REDIRECT_DELAY_MS,
    )
    return () => window.clearTimeout(timer)
  }, [location.key, navigate, newPersonalBestSaved, successFlashLocationKey])

  useEffect(() => {
    if (savePhase !== 'success') return undefined

    const timer = window.setTimeout(
      () => setSavePhase('idle'),
      SUCCESS_BUTTON_FEEDBACK_MS,
    )
    return () => window.clearTimeout(timer)
  }, [savePhase])

  useEffect(() => {
    let active = true
    const loadExercises = async () => {
      if (!location.pathname.startsWith('/logworkout')) return
      if (!session?.access_token || !user?.id) return

      try {
        const items = await getCachedExercises(user.id, async () => {
          const response = await authFetchRef.current('/exercises', {
            headers: { Authorization: `Bearer ${session.access_token}` },
          })
          if (!response.ok) return null
          const result = await response.json()
          return Array.isArray(result?.exercises) ? result.exercises : []
        })
        if (active && items !== null) setExerciseOptions(items)
      } catch (error) {
        if (active) {
          setMessage('Failed to load exercises. Please try again.')
          console.error('Failed to load exercises', error)
        }
      }
    }

    loadExercises()
    return () => {
      active = false
    }
  }, [session, exerciseVersion, location.pathname, user?.id])

  if (
    location.key !== lastAppliedLocationKey &&
    location.pathname.startsWith('/logworkout')
  ) {
    setLastAppliedLocationKey(location.key)
    const exerciseId = location.state?.exerciseId

    if (exerciseId) {
      setForm((previous) => ({
        ...previous,
        exercise_id: exerciseId,
      }))
    }
  }

  const handleChange = (event) => {
    const { name, value } = event.target
    setForm(prev => ({ ...prev, [name]: value }))
  }

  const selectedExercise = exerciseOptions.find(opt => opt.id === form.exercise_id)
  const selectedCategory = getExerciseCategory(selectedExercise)

  const sortedExerciseOptions = useMemo(
    () => sortExercisesByCategory(exerciseOptions),
    [exerciseOptions]
  )

  const handleSelectExercise = (event, exerciseId) => {
    event.preventDefault()
    event.stopPropagation()
    setForm(prev => ({
      ...prev,
      exercise_id: exerciseId,
      ...(prev.exercise_id === exerciseId
        ? {}
        : {
          weight: '',
          reps: '',
          hours: '',
          minutes: '',
          seconds: '',
          distanceKm: '',
        }),
    }))
    setSelectOpen(false)
  }

  const formatDisplayDate = (isoDate) => {
    if (!isoDate) return ''
    const [year, month, day] = isoDate.split('-')
    return `${day}/${month}/${year}`
  }

  const handleDateClick = () => {
    const input = dateInputRef.current
    if (!input) return

    if (typeof input.showPicker === 'function') {
      try {
        input.showPicker()
      } catch {
        input.focus()
      }
    } else {
      input.focus()
    }
  }

  const handleSubmit = async (event) => {
    event.preventDefault()

    if (!session?.access_token) {
      setGlobalMessage('Please log in again before saving workouts.')
      navigate('/login')
      return
    }

    if (!form.exercise_id) {
      setMessage('Please choose an exercise before saving.')
      return
    }

    const durationSeconds = getValidCardioDuration(form)
    if (selectedCategory === EXERCISE_CATEGORIES.CARDIO && durationSeconds === null) {
      setMessage('Enter a duration greater than zero.')
      return
    }
    const distanceKm = getValidCardioDistanceKm(form.distanceKm)
    if (selectedCategory === EXERCISE_CATEGORIES.CARDIO && distanceKm === null) {
      setMessage('Enter a distance greater than zero.')
      return
    }

    setMessage('')
    setNewPersonalBestSaved(false)
    setSavePhase('saving')
    const startedAt = Date.now()
    let newPersonalBest = false

    try {
      // Compare with this exercise's existing records before the new log is
      // written, so matching the current PB never triggers a celebration.
      try {
        const response = await authFetchRef.current(
          `/workout-logs?exercise_id=${encodeURIComponent(form.exercise_id)}`,
          { headers: { Authorization: `Bearer ${session.access_token}` } },
        )
        if (response.ok) {
          const result = await response.json()
          const logs = Array.isArray(result?.logs) ? result.logs : []
          if (selectedCategory === EXERCISE_CATEGORIES.CARDIO) {
            const previousBestPace = logs
              .map(getPaceSecondsPerKm)
              .filter((pace) => pace !== null)
              .reduce((best, pace) => Math.min(best, pace), Infinity)
            newPersonalBest = durationSeconds / distanceKm < previousBestPace
          } else {
            const previousBestVolume = logs.reduce(
              (best, log) => Math.max(best, (Number(log.weight) || 0) * (Number(log.reps) || 0)),
              0,
            )
            newPersonalBest = Number(form.weight) * Number(form.reps) > previousBestVolume
          }
        }
      } catch (error) {
        console.error('Failed to check personal best', error)
      }

      // Saves the workout and refreshes the shared store, so Dashboard,
      // History and Progress update straight away.
      const logPayload = {
        exercise_id: form.exercise_id,
        log_date: form.date,
      }
      if (selectedCategory === EXERCISE_CATEGORIES.CARDIO) {
        logPayload.duration_seconds = durationSeconds
        logPayload.distance_km = distanceKm
      } else {
        logPayload.weight = Number(form.weight)
        logPayload.reps = Number(form.reps)
      }
      await addLog(logPayload)

      // Keep the spinner up for a minimum stretch so the swap back to the
      // button doesn't feel like a flicker on fast connections.
      const elapsed = Date.now() - startedAt
      const remaining = Math.max(MIN_SPINNER_MS - elapsed, 0)
      if (remaining > 0) {
        await new Promise(resolve => setTimeout(resolve, remaining))
      }

      setForm(buildInitialForm())
      setGlobalMessage('Workout saved successfully.')
      setMessage(SUCCESS_MESSAGE)
      setSavePhase('success')
      setSuccessFlashLocationKey(location.key)
      if (newPersonalBest) {
        const buttonRect = saveActionRef.current?.getBoundingClientRect()
        setNewPersonalBestSaved(true)
        setPbBurst({
          id: Date.now(),
          x: buttonRect ? buttonRect.left + buttonRect.width / 2 : window.innerWidth / 2,
          y: buttonRect ? buttonRect.top + buttonRect.height / 2 : window.innerHeight / 2,
        })
      }
    } catch (error) {
      setMessage(error.message || 'Something went wrong while saving your workout.')
      setSavePhase('idle')
    }
  }

  const isSaving = savePhase === 'saving'
  const isSaveSuccess = savePhase === 'success'
  const successFlash = successFlashLocationKey === location.key
  const visibleMessage =
    message === SUCCESS_MESSAGE && !successFlash ? '' : message
  const isSuccess = visibleMessage === SUCCESS_MESSAGE
  const previewDuration = getValidCardioDuration(form)
  const previewDistance = getValidCardioDistanceKm(form.distanceKm)
  const previewPace = previewDuration && previewDistance
    ? formatPace(previewDuration / previewDistance)
    : null

  return (
    // Tint the page with the selected exercise's category colour.
    <PageBackground
      tone={selectedExercise ? selectedCategory : undefined}
      successFlash={successFlash}
    >
    <LiquidGlassDefs />
    <div className="logworkout-page" data-category={selectedCategory || undefined}>
      <div className="logworkout-card">
        <div className="logworkout-header">
          <h1>Log new workout</h1>
        </div>

        <form onSubmit={handleSubmit} className="logworkout-form">
          <fieldset
            disabled={isSaving || successFlash}
            className="logworkout-fieldset"
          >
            {/* Exercise */}
            <div className="field">
              <span className="field-label">Exercise</span>
              <div className="custom-select" ref={selectRef}>
                <button
                  type="button"
                  className={`custom-select-trigger ${selectedCategory ? `select-${selectedCategory}` : ''}`}
                  onClick={() => setSelectOpen(prev => !prev)}
                  aria-haspopup="listbox"
                  aria-expanded={selectOpen}
                >
                  <span>{selectedExercise ? selectedExercise.name : 'Select an exercise'}</span>
                  <span className={`custom-select-arrow ${selectOpen ? 'open' : ''}`} aria-hidden="true">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M6 9l6 6 6-6" />
                    </svg>
                  </span>
                </button>
                {selectOpen && (
                  <ul className="custom-select-list" role="listbox">
                    {sortedExerciseOptions.map(exercise => {
                      const category = getExerciseCategory(exercise)
                      return (
                        <li
                          key={exercise.id}
                          role="option"
                          aria-selected={exercise.id === form.exercise_id}
                          className={`custom-select-option option-${category.toLowerCase()}${exercise.id === form.exercise_id ? ' selected' : ''}`}
                          onMouseDown={(event) => handleSelectExercise(event, exercise.id)}
                        >
                          {exercise.name}
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            </div>

            {/* Numbers: time and distance for cardio, weight + reps otherwise */}
            {selectedCategory === EXERCISE_CATEGORIES.CARDIO ? (
              <>
                <div className="field">
                  <span className="field-label">Duration</span>
                  <div className="duration-inputs">
                    {[
                      { name: 'hours', label: 'Hours', unit: 'hr', min: 0 },
                      { name: 'minutes', label: 'Minutes', unit: 'min', min: 0, max: 59 },
                      { name: 'seconds', label: 'Seconds', unit: 'sec', min: 0, max: 59 },
                    ].map(({ name, label, unit, min, max }) => (
                      <label key={name} className="unit-field">
                        <input
                          type="number"
                          name={name}
                          value={form[name]}
                          onChange={handleChange}
                          min={min}
                          max={max}
                          step="1"
                          inputMode="numeric"
                          placeholder="0"
                          aria-label={label}
                        />
                        <span className="unit" aria-hidden="true">{unit}</span>
                      </label>
                    ))}
                  </div>
                </div>
                <div className="field">
                  <span className="field-label">Distance</span>
                  <CardioDistancePicker
                    options={CARDIO_DISTANCES_KM.map((distance) => ({
                      value: distance,
                      label: `${distance} km`,
                    }))}
                    selectedValue={Number(form.distanceKm) || null}
                    onSelect={(distance) => setForm((previous) => ({
                      ...previous,
                      distanceKm: String(distance),
                    }))}
                  />
                  {previewPace && <span className="field-hint">Pace: {previewPace}</span>}
                </div>
              </>
            ) : (
              <div className="field-row">
                <label className="field">
                  <span className="field-label">Weight (kg/notches)</span>
                  <input
                    type="number"
                    name="weight"
                    value={form.weight}
                    onChange={handleChange}
                    placeholder="0"
                    min="0"
                    step="any"
                    inputMode="decimal"
                    required
                  />
                </label>

                <label className="field">
                  <span className="field-label">Reps</span>
                  <input
                    type="number"
                    name="reps"
                    value={form.reps}
                    onChange={handleChange}
                    placeholder="0"
                    min="0.5"
                    step="any"
                    inputMode="decimal"
                    required
                  />
                </label>
              </div>
            )}

            {/* Date */}
            <div className="field">
              <span className="field-label">Date</span>
              <div className="date-picker-field" onClick={handleDateClick}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                  <line x1="16" y1="2" x2="16" y2="6"></line>
                  <line x1="8" y1="2" x2="8" y2="6"></line>
                  <line x1="3" y1="10" x2="21" y2="10"></line>
                </svg>
                <input
                  type="text"
                  value={formatDisplayDate(form.date)}
                  readOnly
                  placeholder="Select a date"
                  className="date-display-input"
                  tabIndex={-1}
                  aria-hidden="true"
                  onClick={handleDateClick}
                />
                {/* Real native date input, stretched invisibly over the whole
                    field so the tap/click lands on it directly. Mobile browsers
                    (iOS Safari in particular) only open the native picker UI for
                    a genuine user gesture on the input itself — a JS-triggered
                    .click()/.focus()/showPicker() on a hidden input is ignored
                    on iOS and unreliable elsewhere. */}
                <input
                  ref={dateInputRef}
                  type="date"
                  name="date"
                  value={form.date}
                  onChange={handleChange}
                  onClick={handleDateClick}
                  required
                  aria-label="Date"
                  className="date-native-input"
                />
              </div>
            </div>

            <div className="logworkout-actions">
              <div
                ref={saveActionRef}
                className={`save-action${isSaving ? ' is-saving' : ''}${isSaveSuccess ? ' is-success' : ''}`}
              >
                <button
                  type="submit"
                  className="primary-btn"
                  disabled={isSaving || successFlash}
                  aria-label={
                    isSaving
                      ? 'Saving workout'
                      : isSaveSuccess
                        ? 'Workout saved'
                        : 'Save workout'
                  }
                >
                  <span className="save-label">Save workout</span>
                  <span className="save-spinner" aria-hidden={!isSaving}>
                    <LoadingSpinner size={32} />
                  </span>
                  <span className="save-success-mark" aria-hidden={!isSaveSuccess}>
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      aria-hidden="true"
                      focusable="false"
                    >
                      <path
                        d="m5 12.5 4.5 4.5L19 7"
                        stroke="currentColor"
                        strokeWidth="2.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                </button>
                {pbBurst && createPortal(
                  <span key={pbBurst.id} className="pb-confetti" aria-hidden="true">
                    {Array.from({ length: 48 }, (_, index) => {
                      const angle = ((index * 137.5) % 360) * Math.PI / 180
                      const spread = 70 + (index % 6) * 24
                      return (
                        <i
                          key={index}
                          style={{
                            '--confetti-origin-x': `${pbBurst.x}px`,
                            '--confetti-origin-y': `${pbBurst.y}px`,
                            '--confetti-x': `${Math.cos(angle) * spread}px`,
                            '--confetti-up': `${-pbBurst.y - 12}px`,
                            '--confetti-delay': `${(index % 9) * 35}ms`,
                            '--confetti-hue': `${index * 47}`,
                          }}
                        />
                      )
                    })}
                  </span>,
                  document.body,
                )}
              </div>
            </div>
          </fieldset>
        </form>

        {visibleMessage && (
          <p
            className={`status-message ${isSuccess ? 'is-success' : 'is-error'}`}
            role="status"
            aria-live="polite"
          >
            <span>{visibleMessage}</span>
            {isSuccess && <img className="proud" src="/proud.png" alt="proud" />}
          </p>
        )}
        {newPersonalBestSaved && (
          <p className="status-message is-success pb-message" role="status" aria-live="polite">
            <span>{PB_MESSAGE}</span>
          </p>
        )}
      </div>
    </div>
    </PageBackground>
  )
}

export default LogWorkoutPage
