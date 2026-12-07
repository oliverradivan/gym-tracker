import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/authContext'
import { useWorkouts } from '../context/WorkoutsContext'
import { useTheme } from '../context/themeContext'
import { useLocalStorageState } from '../hooks/useLocalStorageState'
import { parseApiResponse } from '../utils/apiRequest'
import {
  EXERCISE_CATEGORIES,
  getExerciseCategory,
  getExerciseCategoryColor,
  isDefaultCardioExercise,
} from '../utils/exerciseCategory'
import { sortExercisesByCategory } from '../utils/exerciseSorting'
import {
  Palette,
  Activity,
  User,
  Lock,
  ShieldAlert,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Dumbbell,
  Pencil,
  Trash2,
  Check,
  X,
} from 'lucide-react'
import './settings.css'
import PageBackground from '../components/PageBackground'

const GRAPH_SCROLL_SETTING_KEY = 'workout-tracker-graph-scroll-enabled'
const EXERCISE_CREATION_CATEGORIES = Object.values(EXERCISE_CATEGORIES).filter(
  (category) => category !== EXERCISE_CATEGORIES.CARDIO
)

const TABS = [
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'graph', label: 'Graph', icon: Activity },
  { id: 'exercises', label: 'Exercise Editor', icon: Dumbbell },
  { id: 'account', label: 'Account', icon: User },
  { id: 'security', label: 'Security', icon: Lock },
  { id: 'danger', label: 'Danger Zone', icon: ShieldAlert, danger: true },
]

function PasswordField({
  id,
  label,
  value,
  onChange,
  placeholder,
  disabled,
  autoComplete,
  hint,
}) {
  const [visible, setVisible] = useState(false)

  return (
    <div className="form-group">
      <label htmlFor={id}>{label}</label>
      <div className="password-field">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          disabled={disabled}
          autoComplete={autoComplete}
        />
        <button
          type="button"
          className="password-visibility-btn"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
          aria-pressed={visible}
        >
          {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
      </div>
      {hint && <small>{hint}</small>}
    </div>
  )
}

function SettingsPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { user, session, setUser, handleLogout, authFetch } = useAuth()
  const { notifyExerciseChange } = useWorkouts()
  const { themePreference, setThemePreference } = useTheme()

  // State for forms
  const [activeTab, setActiveTab] = useState(() =>
    location.state?.activeTab === 'exercises' ? 'exercises' : 'appearance'
  )
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  // Username form
  const [newUsername, setNewUsername] = useState('')
  const [usernameLoading, setUsernameLoading] = useState(false)

  // Password form
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordLoading, setPasswordLoading] = useState(false)

  // Delete account
  const [deletePassword, setDeletePassword] = useState('')
  const [deleteConfirm, setDeleteConfirm] = useState('')
  const [deleteLoading, setDeleteLoading] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [graphScrollable, setGraphScrollable] = useLocalStorageState(
    GRAPH_SCROLL_SETTING_KEY,
    () => window.matchMedia('(max-width: 640px)').matches
  )
  const [exercises, setExercises] = useState([])
  const [exercisesLoading, setExercisesLoading] = useState(false)
  const [exercisesError, setExercisesError] = useState('')
  const [editingExerciseId, setEditingExerciseId] = useState(null)
  const [exerciseNameDraft, setExerciseNameDraft] = useState('')
  const [exerciseCategoryDraft, setExerciseCategoryDraft] = useState('')
  const [exerciseBusyId, setExerciseBusyId] = useState(null)
  const [newExerciseName, setNewExerciseName] = useState('')
  const [newExerciseCategory, setNewExerciseCategory] = useState(
    EXERCISE_CATEGORIES.OTHER
  )
  const [exerciseCreating, setExerciseCreating] = useState(false)
  const [exerciseCategoryOpen, setExerciseCategoryOpen] = useState(false)
  const exerciseCategoryRef = useRef(null)
  const exerciseCategoryTriggerRef = useRef(null)
  const exerciseCategoryOptionRefs = useRef([])

  const currentUsername = user?.user_metadata?.username || 'User'
  const visibleExercises = exercises.filter(
    (exercise) => !isDefaultCardioExercise(exercise)
  )
  const sortedExercises = sortExercisesByCategory(visibleExercises)

  useEffect(() => {
    if (activeTab !== 'exercises' || !session?.access_token) return

    let active = true
    const loadExercises = async () => {
      setExercisesLoading(true)
      setExercisesError('')
      try {
        const response = await authFetch('/exercises', {
          headers: { Authorization: `Bearer ${session.access_token}` },
        })
        const result = await parseApiResponse(response, 'Failed to load exercises')
        if (active) {
          setExercises(Array.isArray(result?.exercises) ? result.exercises : [])
        }
      } catch (err) {
        if (active) setExercisesError(err.message)
      } finally {
        if (active) setExercisesLoading(false)
      }
    }

    loadExercises()
    return () => {
      active = false
    }
  }, [activeTab, authFetch, session?.access_token])

  // Switching tabs clears any leftover success/error banner from the
  // previous tab so it can't show up somewhere it no longer applies.
  const selectTab = (tabId) => {
    setActiveTab(tabId)
    setMessage('')
    setError('')
  }

  useEffect(() => {
    const handlePointerDown = (event) => {
      if (
        exerciseCategoryRef.current &&
        !exerciseCategoryRef.current.contains(event.target)
      ) {
        setExerciseCategoryOpen(false)
      }
    }
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setExerciseCategoryOpen(false)
        exerciseCategoryTriggerRef.current?.focus()
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [])

  const handleExerciseCategoryKeyDown = (event, index) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return

    event.preventDefault()
    if (!exerciseCategoryOpen) {
      setExerciseCategoryOpen(true)
      const nextIndex =
        event.key === 'ArrowUp'
          ? EXERCISE_CREATION_CATEGORIES.length - 1
          : 0
      requestAnimationFrame(() => {
        exerciseCategoryOptionRefs.current[nextIndex]?.focus()
      })
      return
    }

    let nextIndex = index
    if (event.key === 'ArrowDown') {
      nextIndex = (index + 1) % EXERCISE_CREATION_CATEGORIES.length
    } else if (event.key === 'ArrowUp') {
      nextIndex =
        (index - 1 + EXERCISE_CREATION_CATEGORIES.length) %
        EXERCISE_CREATION_CATEGORIES.length
    } else if (event.key === 'Home') {
      nextIndex = 0
    } else if (event.key === 'End') {
      nextIndex = EXERCISE_CREATION_CATEGORIES.length - 1
    }
    exerciseCategoryOptionRefs.current[nextIndex]?.focus()
  }

  const selectExerciseCategory = (category) => {
    setNewExerciseCategory(category)
    setExerciseCategoryOpen(false)
    exerciseCategoryTriggerRef.current?.focus()
  }

  const handleSaveExercise = async (exercise) => {
    const name = exerciseNameDraft.trim()
    if (!name) {
      setError('Exercise name cannot be empty.')
      return
    }

    setExerciseBusyId(exercise.id)
    setError('')
    setMessage('')
    try {
      const response = await authFetch(`/exercises/${exercise.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ name, category: exerciseCategoryDraft }),
      })
      const result = await parseApiResponse(response, 'Failed to update exercise')
      setExercises((previous) =>
        previous.map((item) => item.id === exercise.id ? result.exercise : item)
      )
      setEditingExerciseId(null)
      setMessage('Exercise updated.')
      notifyExerciseChange()
    } catch (err) {
      setError(err.message)
    } finally {
      setExerciseBusyId(null)
    }
  }

  const handleDeleteExercise = async (exercise) => {
    if (!window.confirm(`Delete ${exercise.name} and all its workout logs? This cannot be undone.`)) {
      return
    }

    setExerciseBusyId(exercise.id)
    setError('')
    setMessage('')
    try {
      const response = await authFetch(`/exercises/${exercise.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${session.access_token}` },
      })
      await parseApiResponse(response, 'Failed to delete exercise')
      setExercises((previous) => previous.filter((item) => item.id !== exercise.id))
      if (editingExerciseId === exercise.id) setEditingExerciseId(null)
      setMessage('Exercise deleted.')
      notifyExerciseChange()
    } catch (err) {
      setError(err.message)
    } finally {
      setExerciseBusyId(null)
    }
  }

  const handleCreateExercise = async (event) => {
    event.preventDefault()
    const name = newExerciseName.trim()
    if (!name) {
      setError('Exercise name cannot be empty.')
      return
    }
    if (!newExerciseCategory) {
      setError('Choose an exercise category.')
      return
    }

    setExerciseCreating(true)
    setError('')
    setMessage('')
    try {
      const response = await authFetch('/exercises', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          name,
          category: newExerciseCategory,
        }),
      })
      const result = await parseApiResponse(response, 'Failed to add exercise')
      setExercises((previous) => [...previous, result.exercise || result])
      setNewExerciseName('')
      setNewExerciseCategory(EXERCISE_CATEGORIES.OTHER)
      setMessage('Exercise added.')
      notifyExerciseChange()
    } catch (err) {
      setError(err.message)
    } finally {
      setExerciseCreating(false)
    }
  }

  const resetDeleteForm = () => {
    setShowDeleteConfirm(false)
    setDeletePassword('')
    setDeleteConfirm('')
  }

  const handleUpdateUsername = async (e) => {
    e.preventDefault()
    if (!newUsername.trim()) {
      setError('Username cannot be empty')
      return
    }

    if (newUsername.length < 3 || newUsername.length > 24) {
      setError('Username must be 3-24 characters')
      return
    }

    if (!/^[a-zA-Z0-9]+$/.test(newUsername)) {
      setError('Username must be alphanumeric')
      return
    }

    if (!session?.access_token) {
      setError('Your session has expired. Please log in again.')
      return
    }

    setUsernameLoading(true)
    setError('')
    setMessage('')

    try {
      const response = await authFetch('/profile/username', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ username: newUsername }),
      })

      await parseApiResponse(response, 'Failed to update username')

      setMessage('Username updated successfully')
      setUser((prev) => {
        if (!prev) return prev
        return {
          ...prev,
          user_metadata: { ...prev.user_metadata, username: newUsername, full_name: newUsername },
        }
      })
      setNewUsername('')
    } catch (err) {
      setError(err.message)
    } finally {
      setUsernameLoading(false)
    }
  }

  const handleUpdatePassword = async (e) => {
    e.preventDefault()
    setError('')
    setMessage('')

    if (!session?.access_token) {
      setError('Your session has expired. Please log in again.')
      return
    }

    if (!currentPassword || !newPassword || !confirmPassword) {
      setError('All fields are required')
      return
    }

    if (newPassword !== confirmPassword) {
      setError('New passwords do not match')
      return
    }

    if (newPassword.length < 10) {
      setError('New password must be at least 10 characters')
      return
    }

    setPasswordLoading(true)

    try {
      const response = await authFetch('/profile/password', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      })

      await parseApiResponse(response, 'Failed to update password')

      setMessage('Password updated successfully')
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
    } catch (err) {
      setError(err.message)
    } finally {
      setPasswordLoading(false)
    }
  }

  const handleDeleteAccount = async (e) => {
    e.preventDefault()
    setError('')
    setMessage('')

    if (!session?.access_token) {
      setError('Your session has expired. Please log in again.')
      return
    }

    if (deleteConfirm !== 'DELETE') {
      setError('Please type "DELETE" to confirm')
      return
    }

    setDeleteLoading(true)

    try {
      const response = await authFetch('/profile', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ password: deletePassword }),
      })

      await parseApiResponse(response, 'Failed to delete account')

      setMessage('Account deleted. Logging out...')
      setTimeout(() => {
        handleLogout()
        navigate('/login')
      }, 2000)
    } catch (err) {
      setError(err.message)
    } finally {
      setDeleteLoading(false)
    }
  }

  return (
   <PageBackground>
    <div className="settings-page">
      <header className="topbar">
        <div>
          <span className="eyebrow">Settings</span>
          <h2>Account Settings</h2>
        </div>
<Link to="/login" className="logout-link" onClick={handleLogout}>
  <span className="nav-icon" aria-hidden="true">
    <svg viewBox="0 0 24 24">
      <path d="M9 7.5V6.8A2.8 2.8 0 0 1 11.8 4h4.4A2.8 2.8 0 0 1 19 6.8v10.4A2.8 2.8 0 0 1 16.2 20h-4.4A2.8 2.8 0 0 1 9 17.2v-.7M15 12H4m0 0 3-3m-3 3 3 3" />
    </svg>
  </span>
  <span>Log out</span>
</Link>
      </header>

      <div className="settings-container">
        <nav className="settings-sidebar">
          {TABS.map(({ id, label, icon: Icon, danger }) => (
            <button
              key={id}
              className={`settings-tab ${danger ? 'danger' : ''} ${activeTab === id ? 'active' : ''}`}
              onClick={() => selectTab(id)}
              aria-current={activeTab === id ? 'page' : undefined}
            >
              <Icon className="tab-icon" size={16} aria-hidden="true" />
              {label}
            </button>
          ))}
        </nav>

        <div className="settings-content">
          {message && (
            <div className="success-message" role="status">
              <CheckCircle2 size={16} aria-hidden="true" />
              <span>{message}</span>
            </div>
          )}
          {error && (
            <div className="error-message" role="alert">
              <AlertCircle size={16} aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {/* Appearance Tab */}
          {activeTab === 'appearance' && (
            <section className="settings-section">
              <h3>Appearance</h3>
              <div className="setting-item">
                <div className="setting-label">
                  <span className="setting-label-title">Color theme</span>
                  <p className="setting-description">
                    Choose a theme or follow your phone&apos;s appearance setting.
                  </p>
                </div>
                <div className="theme-options" role="group" aria-label="Color theme">
                  {[
                    ['light', 'Light'],
                    ['dark', 'Dark'],
                    ['system', 'System'],
                  ].map(([preference, label]) => (
                    <button
                      key={preference}
                      type="button"
                      aria-pressed={themePreference === preference}
                      className={`theme-option${themePreference === preference ? ' is-selected' : ''}`}
                      onClick={() => setThemePreference(preference)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* Graph Tab */}
          {activeTab === 'graph' && (
            <section className="settings-section">
              <h3>Graph settings</h3>
              <div className="setting-item">
                <div className="setting-label">
                  <label htmlFor="graph-scroll-toggle">Use scrollable graph</label>
                  <p className="setting-description">
                    Enable horizontal scrolling to allow for a smoother viewing experience. (for mobile only)
                  </p>
                  <p className="small-text">
                    {graphScrollable ? 'Scrollable — drag to navigate' : 'Compressed — all data visible'}
                  </p>
                </div>
                <button
                  id="graph-scroll-toggle"
                  type="button"
                  role="switch"
                  aria-checked={graphScrollable}
                  className={`theme-toggle ${graphScrollable ? 'is-on' : ''}`}
                  onClick={() => setGraphScrollable((prev) => !prev)}
                >
                  <span className="toggle-track" />
                  <span className="toggle-thumb" />
                </button>
              </div>
            </section>
          )}

          {activeTab === 'exercises' && (
            <section className="settings-section">
              <h3>Exercise editor</h3>
              <p className="exercise-editor-intro">
                Manage your personal exercise list. Deleting an exercise also
                permanently removes its workout logs.
              </p>
              <section className="exercise-create-card" aria-labelledby="exercise-create-title">
                <div>
                  <h4 id="exercise-create-title">Add an exercise</h4>
                  <p className="exercise-create-copy">
                    Can't find what you're looking for? Add it to your exercise library.
                  </p>
                </div>
                <form className="exercise-create-form" onSubmit={handleCreateExercise}>
                  <div className="exercise-create-field">
                    <label htmlFor="new-exercise-name">Exercise name</label>
                    <input
                      id="new-exercise-name"
                      value={newExerciseName}
                      placeholder="e.g. Incline Bench Press"
                      maxLength={80}
                      onChange={(event) => setNewExerciseName(event.target.value)}
                      disabled={exerciseCreating}
                      required
                    />
                  </div>
                  <div className="exercise-create-field exercise-create-category">
                    <label id="new-exercise-category-label">Category</label>
                    <div className="exercise-category-select" ref={exerciseCategoryRef}>
                      <button
                        ref={exerciseCategoryTriggerRef}
                        id="new-exercise-category"
                        type="button"
                        className={`exercise-category-trigger${exerciseCategoryOpen ? ' is-open' : ''}`}
                        aria-labelledby="new-exercise-category-label new-exercise-category-value"
                        aria-haspopup="listbox"
                        aria-expanded={exerciseCategoryOpen}
                        aria-controls="exercise-category-listbox"
                        onClick={() => setExerciseCategoryOpen((previous) => !previous)}
                        onKeyDown={(event) =>
                          handleExerciseCategoryKeyDown(event, -1)
                        }
                        disabled={exerciseCreating}
                      >
                        <span className="exercise-category-trigger-content">
                          <span
                            className="exercise-category-dot"
                            style={{
                              backgroundColor: getExerciseCategoryColor(newExerciseCategory),
                            }}
                            aria-hidden="true"
                          />
                          <span id="new-exercise-category-value">
                            {newExerciseCategory}
                          </span>
                        </span>
                        <svg
                          className={`exercise-category-arrow${exerciseCategoryOpen ? ' is-open' : ''}`}
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          aria-hidden="true"
                        >
                          <path d="M6 9l6 6 6-6" />
                        </svg>
                      </button>
                      {exerciseCategoryOpen && (
                        <ul
                          id="exercise-category-listbox"
                          className="exercise-category-list"
                          role="listbox"
                          aria-labelledby="new-exercise-category-label"
                        >
                          {EXERCISE_CREATION_CATEGORIES.map((category, index) => (
                            <li
                              key={category}
                              className="exercise-category-option-wrap"
                              role="presentation"
                            >
                              <button
                                ref={(element) => {
                                  exerciseCategoryOptionRefs.current[index] = element
                                }}
                                type="button"
                                role="option"
                                aria-selected={category === newExerciseCategory}
                                tabIndex={category === newExerciseCategory ? 0 : -1}
                                className={`exercise-category-option${category === newExerciseCategory ? ' is-selected' : ''}`}
                                onClick={() => selectExerciseCategory(category)}
                                onKeyDown={(event) =>
                                  handleExerciseCategoryKeyDown(event, index)
                                }
                              >
                                <span
                                  className="exercise-category-dot"
                                  style={{
                                    backgroundColor: getExerciseCategoryColor(category),
                                  }}
                                  aria-hidden="true"
                                />
                                <span>{category}</span>
                                {category === newExerciseCategory && (
                                  <Check
                                    className="exercise-category-check"
                                    size={16}
                                    aria-hidden="true"
                                  />
                                )}
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                  <button type="submit" className="exercise-create-submit" disabled={exerciseCreating}>
                    {exerciseCreating ? 'Adding…' : 'Add exercise'}
                  </button>
                </form>
              </section>
              {exercisesLoading ? (
                <p className="exercise-editor-status" role="status">Loading exercises…</p>
              ) : exercisesError ? (
                <p className="error-message" role="alert">{exercisesError}</p>
              ) : visibleExercises.length === 0 ? (
                <p className="exercise-editor-empty">
                  You haven&apos;t added any exercises yet.
                </p>
              ) : (
                <ul className="exercise-editor-list">
                  {sortedExercises.map((exercise) => {
                    const isEditing = editingExerciseId === exercise.id
                    const isBusy = exerciseBusyId === exercise.id
                    const category = getExerciseCategory(exercise)
                    return (
                      <li
                        className="exercise-editor-item"
                        key={exercise.id}
                        data-category={category}
                        aria-label={`${exercise.name}, ${category} category`}
                        style={{
                          '--exercise-category-color': getExerciseCategoryColor(
                            category
                          ),
                        }}
                      >
                        <div className="exercise-editor-details">
                          {isEditing ? (
                            <>
                              <input
                                aria-label={`Edit ${exercise.name}`}
                                value={exerciseNameDraft}
                                maxLength={80}
                                onChange={(event) => setExerciseNameDraft(event.target.value)}
                                disabled={isBusy}
                              />
                              <select
                                aria-label={`Edit category for ${exercise.name}`}
                                value={exerciseCategoryDraft}
                                onChange={(event) => setExerciseCategoryDraft(event.target.value)}
                                disabled={isBusy}
                              >
                                {Object.values(EXERCISE_CATEGORIES).map((category) => (
                                  <option key={category} value={category}>{category}</option>
                                ))}
                              </select>
                            </>
                          ) : (
                            <span className="exercise-editor-name">{exercise.name}</span>
                          )}
                        </div>
                        <div className="exercise-editor-actions">
                          {isEditing ? (
                            <>
                              <button
                                type="button"
                                className="exercise-editor-btn"
                                aria-label={`Save ${exercise.name}`}
                                onClick={() => handleSaveExercise(exercise)}
                                disabled={isBusy}
                              >
                                <Check size={17} aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                className="exercise-editor-btn"
                                aria-label={`Cancel editing ${exercise.name}`}
                                onClick={() => setEditingExerciseId(null)}
                                disabled={isBusy}
                              >
                                <X size={17} aria-hidden="true" />
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                className="exercise-editor-btn"
                                aria-label={`Edit ${exercise.name}`}
                                onClick={() => {
                                  setExerciseNameDraft(exercise.name)
                                  setExerciseCategoryDraft(exercise.category)
                                  setEditingExerciseId(exercise.id)
                                }}
                                disabled={isBusy}
                              >
                                <Pencil size={16} aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                className="exercise-editor-btn is-danger"
                                aria-label={`Delete ${exercise.name}`}
                                onClick={() => handleDeleteExercise(exercise)}
                                disabled={isBusy}
                              >
                                <Trash2 size={16} aria-hidden="true" />
                              </button>
                            </>
                          )}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          )}

          {/* Account Tab */}
          {activeTab === 'account' && (
            <section className="settings-section">
              <h3>Account Information</h3>
              <div className="setting-item">
                <div className="setting-label">
                  <label>Current Username</label>
                </div>
                <p className="current-value">{currentUsername}</p>
              </div>

              <form onSubmit={handleUpdateUsername} className="settings-form">
                <h4>Change Username</h4>
                <div className="form-group">
                  <label htmlFor="new-username">New Username</label>
                  <input
                    id="new-username"
                    type="text"
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    placeholder="Enter new username"
                    disabled={usernameLoading}
                  />
                  <small>Username must be 3-24 characters, alphanumeric only</small>
                </div>
                <button type="submit" className="primary-btn" disabled={usernameLoading}>
                  {usernameLoading ? 'Updating...' : 'Update Username'}
                </button>
              </form>
            </section>
          )}

          {/* Security Tab */}
          {activeTab === 'security' && (
            <section className="settings-section">
              <form onSubmit={handleUpdatePassword} className="settings-form">
                <h3>Change Password</h3>
                <PasswordField
                  id="current-password"
                  label="Current Password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Enter your current password"
                  disabled={passwordLoading}
                  autoComplete="current-password"
                />
                <PasswordField
                  id="new-password"
                  label="New Password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password"
                  disabled={passwordLoading}
                  autoComplete="new-password"
                  hint="At least 10 characters."
                />
                <PasswordField
                  id="confirm-password"
                  label="Confirm New Password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm new password"
                  disabled={passwordLoading}
                  autoComplete="new-password"
                />
                <button type="submit" className="primary-btn" disabled={passwordLoading}>
                  {passwordLoading ? 'Updating...' : 'Update Password'}
                </button>
              </form>
            </section>
          )}

          {/* Danger Zone Tab */}
          {activeTab === 'danger' && (
            <section className="settings-section danger-zone">
              <h3>
                <ShieldAlert size={18} aria-hidden="true" style={{ verticalAlign: 'text-bottom', marginRight: 8 }} />
                Danger Zone
              </h3>
              <div className="danger-item">
                <div>
                  <h4>Delete Account</h4>
                  <p>
                    Permanently delete your account and all associated data. This action cannot be undone.
                  </p>
                </div>
                <button
                  type="button"
                  className="danger-btn danger-btn--outline"
                  aria-expanded={showDeleteConfirm}
                  onClick={() => (showDeleteConfirm ? resetDeleteForm() : setShowDeleteConfirm(true))}
                  disabled={deleteLoading}
                >
                  {showDeleteConfirm ? 'Cancel' : 'Delete Account'}
                </button>
              </div>

              {showDeleteConfirm && (
                <form onSubmit={handleDeleteAccount} className="delete-confirmation">
                  <div className="warning-box">
                    <AlertCircle size={16} aria-hidden="true" />
                    <span>
                      This will permanently delete your account and all your workout data. This
                      cannot be undone.
                    </span>
                  </div>
                  <div className="form-group">
                    <label htmlFor="delete-password">Confirm with your password</label>
                    <input
                      id="delete-password"
                      type="password"
                      autoComplete="current-password"
                      value={deletePassword}
                      onChange={(e) => setDeletePassword(e.target.value)}
                      placeholder="Enter your password"
                      disabled={deleteLoading}
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="delete-confirm">
                      Type <strong>DELETE</strong> to confirm
                    </label>
                    <input
                      id="delete-confirm"
                      type="text"
                      autoComplete="off"
                      value={deleteConfirm}
                      onChange={(e) => setDeleteConfirm(e.target.value.toUpperCase())}
                      placeholder="DELETE"
                      disabled={deleteLoading}
                    />
                  </div>
                  <div className="button-group">
                    <button
                      type="button"
                      className="ghost-btn"
                      onClick={resetDeleteForm}
                      disabled={deleteLoading}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="danger-btn"
                      disabled={deleteLoading || !deletePassword || deleteConfirm !== 'DELETE'}
                    >
                      {deleteLoading ? 'Deleting...' : 'Permanently Delete Account'}
                    </button>
                  </div>
                </form>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
   </PageBackground>
  )
}

export default SettingsPage
