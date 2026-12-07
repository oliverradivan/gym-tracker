import { useEffect, useMemo, useRef, useState } from 'react'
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

const EMPTY_EXERCISES = []

function DashboardPage() {
  const [daysBeforeWeek, setDaysBeforeWeek] = useState(28)
  const [calendarExpanded, setCalendarExpanded] = useState(false)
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
  const username =
    user?.user_metadata?.username ||
    user?.user_metadata?.full_name ||
    'Athlete'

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
          loading={exercisesLoading}
          loadError={exerciseLoadError}
        />
      </main>
    </div>
   </PageBackground>
  )
}

export default DashboardPage