import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Link, MemoryRouter } from 'react-router-dom'

vi.mock('../context/authContext', () => ({
  useAuth: (() => {
    const auth = {
    user: { user_metadata: { username: 'tester' } },
    session: null,
    authFetch: vi.fn(),
    setUser: vi.fn(),
    setMessage: vi.fn(),
    handleAuth: vi.fn(),
    handleLogout: vi.fn(),
    loading: false,
    message: '',
    messageType: '',
    }
    return () => auth
  })(),
}))

vi.mock('../context/WorkoutsContext', () => ({
  useWorkouts: (() => {
    const workouts = {
    sessions: [],
    loading: false,
    sessionsError: '',
    loadSessions: vi.fn(),
    dashboardSessions: [],
    dashboardLoading: false,
    dashboardError: '',
    totalDaysExercised: 0,
    version: 0,
    exerciseVersion: 0,
    notifyExerciseChange: vi.fn(),
    deleteLog: vi.fn(),
    addLog: vi.fn(),
    }
    return () => workouts
  })(),
}))

vi.mock('../context/themeContext', () => ({
  useTheme: () => ({
    theme: 'light',
    themePreference: 'light',
    setThemePreference: vi.fn(),
    toggleTheme: vi.fn(),
  }),
}))

vi.mock('./components/ProgressChartPanel', () => ({
  default: () => <div data-testid="progress-chart-panel" />,
}))
vi.mock('./components/ProgressHistoryTable', () => ({
  default: () => <div data-testid="progress-history-table" />,
}))

import NotFoundPage from './404'
import DashboardPage from './dashboard'
import HistoryPage from './history'
import LoginPage from './login'
import LogWorkoutPage from './logworkout'
import ProgressPage from './progress'
import RegisterPage from './register'
import SettingsPage from './settings'
import SwipeDeck from '../components/SwipeDeck'
import DashboardCalendarSection from './components/DashboardCalendarSection'
import ProgressHistoryTable from './components/ProgressHistoryTable'

afterEach(() => {
  cleanup()
})

function renderPage(page) {
  return render(<MemoryRouter>{page}</MemoryRouter>)
}

const cases = [
  ['not-found page', () => <NotFoundPage />],
  ['dashboard page', () => <DashboardPage />],
  ['history page', () => <HistoryPage />],
  ['login page', () => <LoginPage />],
  ['log workout page', () => <LogWorkoutPage />],
  ['progress page', () => <ProgressPage />],
  ['register page', () => <RegisterPage />],
  ['settings page', () => <SettingsPage />],
  [
    'dashboard calendar section',
    () => (
      <DashboardCalendarSection
        calendarDays={[]}
        calendarExpanded={false}
        calendarTrained={0}
        setCalendarExpanded={vi.fn()}
        weekStats={{ days: [], todayKey: '2025-01-01', trained: 0 }}
      />
    ),
  ],
  [
    'progress history table',
    () => (
      <ProgressHistoryTable
        category="Push"
        formatDisplayDate={(value) => value}
        progress={[]}
      />
    ),
  ],
]

describe('page render smoke tests', () => {
  it.each(cases)('renders the %s', (_name, createPage) => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn().mockImplementation((media) => ({
        matches: false,
        media,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    })

    const { container } = renderPage(createPage())

    expect(container.firstChild).not.toBeNull()
  })

  it('loads swipe pages on demand and keeps a visited page mounted', async () => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn().mockImplementation((media) => ({
        matches: false,
        media,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    })

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Link to="/history">Open history</Link>
        <Link to="/dashboard">Back to dashboard</Link>
        <Link to="/settings" state={{ activeTab: 'exercises' }}>Open settings</Link>
        <SwipeDeck />
      </MemoryRouter>,
    )

    fireEvent.click(screen.getByRole('link', { name: 'Open settings' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Category' }))
    fireEvent.click(await screen.findByRole('option', { name: 'Pull' }))
    const exerciseNameInput = await screen.findByPlaceholderText('Exercise name')
    expect(screen.queryByRole('heading', { name: 'Workout history' })).toBeNull()
    fireEvent.change(exerciseNameInput, { target: { value: 'Saved draft' } })
    fireEvent.click(screen.getByRole('link', { name: 'Open history' }))

    await screen.findByRole('heading', { name: 'Workout history' })
    fireEvent.click(screen.getByRole('link', { name: 'Back to dashboard' }))

    await waitFor(() => {
      expect(screen.getByPlaceholderText('Exercise name').value).toBe('Saved draft')
    })
  })
})
