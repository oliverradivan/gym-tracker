import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/authContext'
import { useWorkouts } from '../context/WorkoutsContext'
import { useTheme } from '../context/themeContext'
import { useLocalStorageState } from '../hooks/useLocalStorageState'
import { parseApiResponse } from '../utils/apiRequest'
import { getCachedExercises } from '../lib/exerciseCache'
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

function ExerciseCategoryPicker({ value, onChange, disabled }) {
  const [isOpen, setIsOpen] = useState(false)
  const pickerRef = useRef(null)
  const triggerRef = useRef(null)
  const optionRefs = useRef([])
  const selectedIndex = EXERCISE_CREATION_CATEGORIES.indexOf(value)
  const selectedColor = value ? getExerciseCategoryColor(value) : 'transparent'

  useEffect(() => {
    if (!isOpen) return

    const handlePointerDown = (event) => {
      if (!pickerRef.current?.contains(event.target)) {
        setIsOpen(false)
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [isOpen])

  useEffect(() => {
    if (isOpen) {
      optionRefs.current[selectedIndex >= 0 ? selectedIndex : 0]?.focus()
    }
  }, [isOpen, selectedIndex])

  const focusOption = (index) => {
    const optionCount = EXERCISE_CREATION_CATEGORIES.length
    const nextIndex = (index + optionCount) % optionCount
    optionRefs.current[nextIndex]?.focus()
  }

  const selectCategory = (category) => {
    onChange(category)
    setIsOpen(false)
    triggerRef.current?.focus()
  }

  const handleOptionKeyDown = (event) => {
    const currentIndex = optionRefs.current.indexOf(event.target)

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      focusOption(currentIndex + 1)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      focusOption(currentIndex - 1)
    } else if (event.key === 'Home') {
      event.preventDefault()
      focusOption(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      focusOption(EXERCISE_CREATION_CATEGORIES.length - 1)
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      selectCategory(EXERCISE_CREATION_CATEGORIES[currentIndex])
    } else if (event.key === 'Escape') {
      event.preventDefault()
      setIsOpen(false)
      triggerRef.current?.focus()
    }
  }

  return (
    <div
      className="exercise-editor-category-picker"
      ref={pickerRef}
      style={{ '--exercise-category-color': selectedColor }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setIsOpen(false)
        }
      }}
    >
      <button
        ref={triggerRef}
        id="new-exercise-category"
        type="button"
        className={`exercise-editor-category-trigger${value ? ' has-category' : ''}`}
        aria-label="Category"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls="new-exercise-category-list"
        disabled={disabled}
        onClick={() => setIsOpen((open) => !open)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            if (!isOpen) setIsOpen(true)
            else focusOption(selectedIndex >= 0 ? selectedIndex : 0)
          }
        }}
      >
        <span className="exercise-editor-category-value">
          <span className="exercise-editor-category-dot" aria-hidden="true" />
          {value || 'Select a category'}
        </span>
        <svg
          className={`exercise-editor-category-arrow${isOpen ? ' is-open' : ''}`}
          viewBox="0 0 20 20"
          fill="none"
          aria-hidden="true"
        >
          <path d="m5 7.5 5 5 5-5" />
        </svg>
      </button>
      {isOpen && (
        <ul
          id="new-exercise-category-list"
          className="exercise-editor-category-list"
          role="listbox"
          aria-label="Exercise category"
          onKeyDown={handleOptionKeyDown}
        >
          {EXERCISE_CREATION_CATEGORIES.map((category, index) => (
            <li
              key={category}
              ref={(element) => {
                optionRefs.current[index] = element
              }}
              className={`exercise-editor-category-option${value === category ? ' is-selected' : ''}`}
              role="option"
              aria-selected={value === category}
              tabIndex={-1}
              style={{
                '--exercise-category-color': getExerciseCategoryColor(category),
              }}
              onClick={() => selectCategory(category)}
            >
              <span className="exercise-editor-category-dot" aria-hidden="true" />
              {category}
            </li>
          ))}
        </ul>
      )}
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
  const [newExerciseCategory, setNewExerciseCategory] = useState('')
  const [exerciseCreating, setExerciseCreating] = useState(false)

  const currentUsername = user?.user_metadata?.username || 'User'
  const visibleExercises = useMemo(
    () => exercises.filter(
      (exercise) => !isDefaultCardioExercise(exercise)
    ),
    [exercises]
  )
  const sortedExercises = useMemo(
    () => sortExercisesByCategory(visibleExercises),
    [visibleExercises]
  )

  useEffect(() => {
    if (activeTab !== 'exercises' || !session?.access_token || !user?.id) return

    let active = true
    const loadExercises = async () => {
      setExercisesLoading(true)
      setExercisesError('')
      try {
        const items = await getCachedExercises(user.id, async () => {
          const response = await authFetch('/exercises', {
            headers: { Authorization: `Bearer ${session.access_token}` },
          })
          const result = await parseApiResponse(response, 'Failed to load exercises')
          return Array.isArray(result?.exercises) ? result.exercises : []
        })
        if (active) {
          setExercises(items)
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
  }, [activeTab, authFetch, session?.access_token, user?.id])

  // Switching tabs clears any leftover success/error banner from the
  // previous tab so it can't show up somewhere it no longer applies.
  const selectTab = (tabId) => {
    setActiveTab(tabId)
    setMessage('')
    setError('')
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
      setNewExerciseCategory('')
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
              <section className="exercise-editor-section exercise-editor-add-card">
                <h3>Add exercise</h3>
                <form className="settings-form exercise-editor-create" onSubmit={handleCreateExercise}>
                  <div className="form-group exercise-editor-name-group">
                    <label htmlFor="new-exercise-name">Name</label>
                    <input
                      id="new-exercise-name"
                      aria-label="Exercise name"
                      value={newExerciseName}
                      maxLength={80}
                      onChange={(event) => setNewExerciseName(event.target.value)}
                      disabled={exerciseCreating || !newExerciseCategory}
                      placeholder={
                        newExerciseCategory
                          ? 'Exercise name'
                          : 'Choose a category first'
                      }
                      required
                    />
                  </div>
                  <div className="form-group exercise-editor-category-group">
                    <label htmlFor="new-exercise-category">Category</label>
                    <ExerciseCategoryPicker
                      value={newExerciseCategory}
                      onChange={setNewExerciseCategory}
                      disabled={exerciseCreating}
                    />
                  </div>
                  <button
                    type="submit"
                    className="primary-btn exercise-editor-submit"
                    disabled={exerciseCreating}
                  >
                    {exerciseCreating ? 'Adding…' : 'Add exercise'}
                  </button>
                </form>
              </section>
              <section className="exercise-editor-section">
                <h3>List of exercises</h3>
                {exercisesLoading ? (
                  <p className="exercise-editor-status" role="status">Loading…</p>
                ) : exercisesError ? (
                  <p className="error-message" role="alert">{exercisesError}</p>
                ) : visibleExercises.length === 0 ? (
                  <p className="exercise-editor-empty">No exercises yet.</p>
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
