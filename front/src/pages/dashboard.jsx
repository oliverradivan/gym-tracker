import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '../context/authContext'
import { useWorkouts } from '../context/WorkoutsContext'
import { toLocalDateKey } from '../lib/dashboardCalendar'
import { sortExercisesByCategory } from '../utils/exerciseSorting'
import { useDashboardCalendar } from '../hooks/useDashboardCalendar'
import { useDashboardWeekScroll } from '../hooks/useDashboardWeekScroll'
import DashboardCalendarSection from './components/DashboardCalendarSection'
import DashboardExerciseSection from './components/DashboardExerciseSection'
import DashboardHeaderSection from './components/DashboardHeaderSection'
import DashboardOverviewSection from './components/DashboardOverviewSection'
import './dashboard.css'
import PageBackground from '../components/PageBackground'
import LiquidGlassDefs from '../components/LiquidGlassDefs'

const initialForm = {
  exercise_name: '',
  category: '',
}
const EMPTY_EXERCISES = []

function DashboardPage() {
  const [form, setForm] = useState(initialForm)
  const [daysBeforeWeek, setDaysBeforeWeek] = useState(28)
  const [calendarExpanded, setCalendarExpanded] = useState(false)
  const [favoriteData, setFavoriteData] = useState({
    userId: null,
    ids: [],
    error: '',
  })
  const [favoriteBusyIds, setFavoriteBusyIds] = useState([])
  const { user, session, authFetch } = useAuth()
  const location = useLocation()
  const authFetchRef = useRef(authFetch)

  useEffect(() => {
    authFetchRef.current = authFetch
  }, [authFetch])

  // The dashboard context keeps its compact workout summary separate from
  // the full history, which is loaded only when the History page is opened.
  const {
    dashboardSessions,
    dashboardLoading,
    dashboardError,
    totalDaysExercised,
    notifyExerciseChange,
    exerciseVersion,
  } = useWorkouts()
  const [exerciseData, setExerciseData] = useState({
    userId: null,
    items: [],
    loaded: false,
    error: '',
  })
  const exercises =
    exerciseData.userId === user?.id
      ? exerciseData.items
      : EMPTY_EXERCISES
  const exercisesLoading = Boolean(
    user?.id &&
      (exerciseData.userId !== user.id || !exerciseData.loaded)
  )
  const exerciseLoadError =
    exerciseData.userId === user?.id ? exerciseData.error : ''
  const favoriteIds =
    favoriteData.userId === user?.id ? favoriteData.ids : []
  const favoriteLoading = Boolean(
    user?.id && favoriteData.userId !== user.id
  )
  const favoriteError =
    favoriteData.userId === user?.id ? favoriteData.error : ''

  const updateExercises = useCallback(
    (update) => {
      setExerciseData((previous) => {
        const currentItems =
          previous.userId === user?.id ? previous.items : []
        return {
          userId: user?.id,
          items:
            typeof update === 'function' ? update(currentItems) : update,
          loaded: true,
          error: '',
        }
      })
    },
    [user?.id],
  )

  const username =
    user?.user_metadata?.username ||
    user?.user_metadata?.full_name ||
    'Athlete'

  const handleChange = (e) => {
    const { name, value } = e.target
    setForm((prev) => ({ ...prev, [name]: value }))
  }

  const handleCreateExercise = async (e) => {
    e.preventDefault()

    if (!form.exercise_name.trim() || !form.category || !session?.access_token) return

    try {
      const response = await authFetchRef.current('/exercises', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          name: form.exercise_name.trim(),
          category: form.category,
        }),
      })

      if (response.ok) {
        const data = await response.json()

        updateExercises((prev) => [
          ...prev,
          data.exercise || data,
        ])
        notifyExerciseChange()

        setForm(initialForm)
      } else {
        const data = await response.json().catch(() => null)

        if (response.status === 409) {
          window.alert('exercise already exists')
        } else {
          window.alert(data?.detail || 'Failed to add exercise.')
        }
      }
    } catch (err) {
      console.error('Failed to create exercise:', err)
      window.alert('Failed to add exercise.')
    }
  }

  const [deletingExerciseId, setDeletingExerciseId] = useState(null)

  const handleDeleteExercise = async (e, exercise) => {
    e.preventDefault()
    e.stopPropagation()

    if (!session?.access_token || deletingExerciseId) return

    setDeletingExerciseId(exercise.id)

    try {
      const response = await authFetch(
        `/exercises/${exercise.id}`,
        {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
        }
      )

      if (response.ok) {
        updateExercises((prev) =>
          prev.filter((item) => item.id !== exercise.id)
        )
        notifyExerciseChange()
      } else {
        const data = await response.json().catch(() => null)

        window.alert(
          data?.detail || 'Failed to remove exercise.'
        )
      }
    } catch (err) {
      console.error('Failed to delete exercise:', err)
      window.alert('Failed to remove exercise.')
    } finally {
      setDeletingExerciseId(null)
    }
  }

  useEffect(() => {
    if (!location.pathname.startsWith('/dashboard') || !session?.access_token) {
      return
    }

    let active = true
    const loadExercises = async () => {
      try {
        const response = await authFetchRef.current('/exercises', {
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
        })

        if (response.ok) {
          const result = await response.json()
          if (active) {
            setExerciseData({
              userId: user?.id,
              items: Array.isArray(result?.exercises) ? result.exercises : [],
              loaded: true,
              error: '',
            })
          }
        } else {
          throw new Error('Failed to load exercises.')
        }
      } catch (error) {
        console.error('Failed to load exercises:', error)
        if (active) {
          setExerciseData({
            userId: user?.id,
            items: [],
            loaded: true,
            error: 'Unable to load exercises.',
          })
        }
      }
    }

    loadExercises()
    return () => {
      active = false
    }
  }, [session, location.pathname, user?.id, exerciseVersion])

  useEffect(() => {
    if (!location.pathname.startsWith('/dashboard') || !session?.access_token) {
      return
    }

    let active = true
    const loadFavorites = async () => {
      try {
        const response = await authFetchRef.current('/exercise-favorites')
        if (!response.ok) throw new Error('Failed to load pinned exercises.')
        const result = await response.json()
        if (active) {
          setFavoriteData({
            userId: user.id,
            ids: Array.isArray(result?.exercise_ids) ? result.exercise_ids : [],
            error: '',
          })
        }
      } catch (error) {
        console.error('Failed to load pinned exercises:', error)
        if (active) {
          setFavoriteData({
            userId: user.id,
            ids: [],
            error: 'Unable to load pinned exercises.',
          })
        }
      }
    }

    loadFavorites()
    return () => {
      active = false
    }
  }, [session, location.pathname, user?.id])

  const handleToggleFavorite = async (exercise) => {
    if (favoriteBusyIds.includes(exercise.id)) return

    const wasPinned = favoriteIds.includes(exercise.id)
    const nextIds = wasPinned
      ? favoriteIds.filter((id) => id !== exercise.id)
      : [...favoriteIds, exercise.id]
    setFavoriteData({ userId: user.id, ids: nextIds, error: '' })
    setFavoriteBusyIds((ids) => [...ids, exercise.id])

    try {
      const response = await authFetch(
        `/exercise-favorites/${encodeURIComponent(exercise.id)}`,
        { method: wasPinned ? 'DELETE' : 'PUT' },
      )
      if (!response.ok) throw new Error('Failed to update pinned exercises.')
    } catch (error) {
      console.error('Failed to update pinned exercise:', error)
      setFavoriteData((previous) => {
        const ids =
          previous.userId === user?.id ? previous.ids : []
        return {
          userId: user?.id,
          ids: wasPinned
            ? [...new Set([...ids, exercise.id])]
            : ids.filter((id) => id !== exercise.id),
          error: 'Could not update pinned exercises. Please try again.',
        }
      })
    } finally {
      setFavoriteBusyIds((ids) => ids.filter((id) => id !== exercise.id))
    }
  }

  /*
   * Today's summary comes from the compact dashboard response.
   */
  const todaySession = useMemo(() => {
    const todayKey = toLocalDateKey(new Date())

    return (
      dashboardSessions.find((sessionItem) => sessionItem.date === todayKey) || null
    )
  }, [dashboardSessions])

  const sortedExercises = useMemo(
    () => sortExercisesByCategory(exercises),
    [exercises]
  )

  /*
   * This week's summary, derived from the sessions the page already loads
   * (no extra request). The week starts on Sunday.
   */
  const { weekStats, calendarDays, calendarTrained } = useDashboardCalendar(
    dashboardSessions,
    daysBeforeWeek
  )
  const { weekScrollRef, loadEarlierDays } = useDashboardWeekScroll(
    weekStats,
    calendarExpanded,
    setDaysBeforeWeek
  )

  return (
   <PageBackground>
    <LiquidGlassDefs />
    <div className="dash-page">
      <main className="dash-shell">
        <DashboardHeaderSection username={username} />

        <DashboardOverviewSection
          loading={dashboardLoading}
          error={dashboardError}
          todaySession={todaySession}
          totalDaysExercised={totalDaysExercised}
          exerciseCount={exercises.length}
          exerciseCountLoading={exercisesLoading}
        />

        <DashboardCalendarSection
          loading={dashboardLoading}
          calendarDays={calendarDays}
          calendarExpanded={calendarExpanded}
          calendarTrained={calendarTrained}
          loadEarlierDays={loadEarlierDays}
          setCalendarExpanded={setCalendarExpanded}
          weekScrollRef={weekScrollRef}
          weekStats={weekStats}
        />

        <DashboardExerciseSection
          exercises={exercises}
          sortedExercises={sortedExercises}
          user={user}
          handleDeleteExercise={handleDeleteExercise}
          deletingExerciseId={deletingExerciseId}
          form={form}
          handleChange={handleChange}
          handleCreateExercise={handleCreateExercise}
          loading={exercisesLoading}
          loadError={exerciseLoadError}
          favoriteIds={favoriteIds}
          favoriteBusyIds={favoriteBusyIds}
          favoriteLoading={favoriteLoading}
          favoriteError={favoriteError}
          onToggleFavorite={handleToggleFavorite}
        />
      </main>
    </div>
   </PageBackground>
  )
}

export default DashboardPage