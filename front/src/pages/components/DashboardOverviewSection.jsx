import { Link } from 'react-router-dom'
import DashboardIcon from './DashboardIcon'

const decimalFormatter = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 1,
})
const wholeFormatter = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 0,
})

function formatVolume(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) return '0'
  return (number >= 1000 ? wholeFormatter : decimalFormatter).format(number)
}

export default function DashboardOverviewSection({
  todaySession,
  totalDaysExercised,
  exerciseCount,
  loading = false,
  error = '',
  exerciseCountLoading = false,
  latestEntry = null,
}) {
  const hasToday = !loading && Boolean(todaySession)

  return (
    <section className="dash-stats" aria-label="Overview">
      <article className="dash-stat" data-tone="orange">
        <span className="dash-stat-icon">
          <DashboardIcon>
            <path d="M5 20V10M12 20V4M19 20v-7" />
          </DashboardIcon>
        </span>
        <span className="dash-stat-label">Today</span>
        <strong className="dash-stat-value">
          {loading ? '–' : hasToday ? formatVolume(todaySession.total_volume) : '–'}
        </strong>
        <span className="dash-stat-unit">
          {loading ? 'Loading summary' : hasToday ? 'kg lifted' : 'not logged yet'}
        </span>
      </article>

      <article className="dash-stat" data-tone="teal">
        <span className="dash-stat-icon">
          <DashboardIcon>
            <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
            <path d="M3.5 10h17M8 3v4M16 3v4" />
          </DashboardIcon>
        </span>
        <span className="dash-stat-label">Trained</span>
        <strong className="dash-stat-value">
          {loading ? '–' : totalDaysExercised}
        </strong>
        <span className="dash-stat-unit">
          {loading
            ? 'Loading summary'
            : totalDaysExercised === 1
              ? 'day logged'
              : 'days logged'}
        </span>
      </article>

      <article className="dash-stat" data-tone="indigo">
        <span className="dash-stat-icon">
          <DashboardIcon>
            <path d="M9 6h11M9 12h11M9 18h11" />
            <circle cx="4.5" cy="6" r="1" />
            <circle cx="4.5" cy="12" r="1" />
            <circle cx="4.5" cy="18" r="1" />
          </DashboardIcon>
        </span>
        <span className="dash-stat-label">Library</span>
        <strong className="dash-stat-value">
          {exerciseCountLoading ? '–' : exerciseCount}
        </strong>
        <span className="dash-stat-unit">
          {exerciseCountLoading
            ? 'Loading library'
            : exerciseCount === 1
              ? 'exercise'
              : 'exercises'}
        </span>
      </article>

      {!loading && !hasToday && (
        <aside className="dash-nudge" aria-label="Log today's workout">
          <div>
            <p className="dash-nudge-title">Nothing logged yet today</p>
            <p className="dash-nudge-sub">It's never too late to start!</p>
          </div>
          <Link to="/logworkout" className="dash-btn">
            Log a workout
          </Link>
        </aside>
      )}

      {!loading && latestEntry && (
        <aside className="dash-nudge dash-repeat-nudge" aria-label="Repeat your last exercise">
          <div>
            <p className="dash-nudge-title">Last: {latestEntry.exercise_name}</p>
            <p className="dash-nudge-sub">Pick up where you left off.</p>
          </div>
          <Link
            to="/logworkout"
            state={{ repeatEntry: latestEntry }}
            className="dash-btn"
          >
            Repeat last exercise
          </Link>
        </aside>
      )}

      {error && (
        <p className="dash-load-error" role="status">
          {error}
        </p>
      )}
    </section>
  )
}