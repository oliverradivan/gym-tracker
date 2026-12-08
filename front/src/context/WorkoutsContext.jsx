/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { useAuth } from './authContext'
import { invalidateExerciseCache } from '../lib/exerciseCache'

const WorkoutsContext = createContext(null)

export function WorkoutsProvider({ children }) {
  const { user, authFetch } = useAuth()

  const [sessions, setSessions] = useState([])
  const [sessionsLoadedFor, setSessionsLoadedFor] = useState(null)
  const [sessionsError, setSessionsError] = useState('')
  const [dashboardSessions, setDashboardSessions] = useState([])
  const [dashboardLoadedFor, setDashboardLoadedFor] = useState(null)
  const [dashboardError, setDashboardError] = useState('')
  const [totalDaysExercised, setTotalDaysExercised] = useState(0)
  // Bumps whenever a workout is logged or deleted, so pages that keep
  // their own fetches (like Progress) know when to refetch.
  const [version, setVersion] = useState(0)
  const [exerciseVersion, setExerciseVersion] = useState(0)

  // authFetch gets a new identity whenever the session refreshes. Keeping
  // it in a ref means a token refresh doesn't trigger a pointless refetch.
  const authFetchRef = useRef(authFetch)
  const currentUserIdRef = useRef(user?.id)
  useEffect(() => {
    authFetchRef.current = authFetch
  }, [authFetch])

  const refreshSessions = useCallback(async () => {
    const requestUserId = currentUserIdRef.current
    if (!requestUserId) return
    try {
      const res = await authFetchRef.current('/workout-sessions')
      if (!res.ok) throw new Error('Failed to load workout sessions.')
      const data = await res.json()
      if (currentUserIdRef.current !== requestUserId) return
      setSessionsError('')
      setSessions(Array.isArray(data?.sessions) ? data.sessions : [])
      setSessionsLoadedFor(requestUserId)
    } catch (err) {
      console.error(err)
      if (currentUserIdRef.current === requestUserId) {
        setSessionsError('Unable to load workout history.')
        setSessionsLoadedFor(requestUserId)
      }
    }
  }, [])

  const refreshDashboard = useCallback(async () => {
    const requestUserId = currentUserIdRef.current
    if (!requestUserId) return

    try {
      const res = await authFetchRef.current('/workout-dashboard')
      if (!res.ok) throw new Error('Failed to load dashboard workouts.')
      const data = await res.json()
      if (currentUserIdRef.current !== requestUserId) return
      setDashboardSessions(Array.isArray(data?.sessions) ? data.sessions : [])
      setTotalDaysExercised(data.total_days_exercised || 0)
      setDashboardError('')
      setDashboardLoadedFor(requestUserId)
    } catch (err) {
      console.error(err)
      if (currentUserIdRef.current === requestUserId) {
        setDashboardError('Unable to load workout summary.')
        setDashboardLoadedFor(requestUserId)
      }
    }
  }, [])

  const loadSessions = useCallback(async () => {
    if (
      sessionsLoadedFor === currentUserIdRef.current &&
      !sessionsError
    ) {
      return
    }
    await refreshSessions()
  }, [refreshSessions, sessionsError, sessionsLoadedFor])

  const notifyExerciseChange = useCallback(() => {
    if (user?.id) invalidateExerciseCache(user.id)
    setExerciseVersion((current) => current + 1)
  }, [user])

  // Load for each signed-in user and prevent late responses from crossing accounts.
  const userId = user?.id
  useEffect(() => {
    currentUserIdRef.current = userId
    if (userId) {
      refreshDashboard()
    }
  }, [userId, refreshDashboard])

  const loading = Boolean(userId && sessionsLoadedFor !== userId)
  const dashboardLoading = Boolean(userId && dashboardLoadedFor !== userId)

  // Save a workout and refresh compact dashboard data. Full history is fetched
  // only after History is opened, and refreshed in the background if loaded.
  const addLog = useCallback(
    async ({ exercise_id, log_date, weight, reps, duration_seconds, distance_km }) => {
      const res = await authFetchRef.current('/workout-logs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ exercise_id, log_date, weight, reps, duration_seconds, distance_km }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || 'Failed to save workout.')
      }
      await refreshDashboard()
      if (sessionsLoadedFor === currentUserIdRef.current) {
        void refreshSessions()
      }
      setVersion((v) => v + 1)
    },
    [refreshDashboard, refreshSessions, sessionsLoadedFor],
  )

  const deleteLog = useCallback(
    async (logId) => {
      const res = await authFetchRef.current(`/workout-logs/${logId}`, {
        method: 'DELETE',
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || 'Failed to delete workout.')
      }
      await Promise.all([refreshSessions(), refreshDashboard()])
      setVersion((v) => v + 1)
    },
    [refreshDashboard, refreshSessions],
  )

  const value = useMemo(
    () => ({
      sessions: sessionsLoadedFor === userId ? sessions : [],
      loading,
      sessionsError,
      refresh: refreshSessions,
      loadSessions,
      dashboardSessions:
        dashboardLoadedFor === userId ? dashboardSessions : [],
      dashboardLoading,
      dashboardError,
      totalDaysExercised:
        dashboardLoadedFor === userId ? totalDaysExercised : 0,
      version,
      exerciseVersion,
      addLog,
      deleteLog,
      notifyExerciseChange,
    }),
    [
      sessions, sessionsLoadedFor, userId, loading, sessionsError, refreshSessions, loadSessions,
      dashboardSessions, dashboardLoadedFor, dashboardLoading, dashboardError,
      totalDaysExercised, version, exerciseVersion,
      addLog, deleteLog, notifyExerciseChange,
    ],
  )

  return <WorkoutsContext.Provider value={value}>{children}</WorkoutsContext.Provider>
}

export function useWorkouts() {
  const context = useContext(WorkoutsContext)
  if (!context) {
    throw new Error('useWorkouts must be used inside WorkoutsProvider')
  }
  return context
}