import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { clearExerciseCache } from '../lib/exerciseCache'

const progressSummarySpies = vi.hoisted(() => ({
  getBestPacePoint: vi.fn(),
}))

vi.mock('../lib/progressSummary', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    getBestPacePoint: (...args) => {
      progressSummarySpies.getBestPacePoint(...args)
      return actual.getBestPacePoint(...args)
    },
  }
})

const defaultAuthFetch = async (path) => {
  if (path === '/exercises') {
    return {
      ok: true,
      json: async () => ({
        exercises: [{ id: 'bench', name: 'Bench Press', category: 'Push' }],
      }),
    }
  }
  if (path.startsWith('/workout-logs/progress')) {
    return {
      ok: true,
      json: async () => ({
        progress: [{ date: '2025-01-01', volume: 100, weight: 100, reps: 5 }],
      }),
    }
  }
  throw new Error(`Unexpected request: ${path}`)
}
const authFetch = vi.fn(defaultAuthFetch)
const session = { access_token: 'test-token' }

vi.mock('../context/authContext', () => ({
  useAuth: () => ({
    user: { id: 'user-1', user_metadata: { username: 'tester' } },
    session,
    authFetch,
    setUser: vi.fn(),
    handleLogout: vi.fn(),
  }),
}))

vi.mock('../context/WorkoutsContext', () => ({
  useWorkouts: () => ({
    sessions: [],
    loading: false,
    version: 0,
    exerciseVersion: 0,
  }),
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
  default: ({ graphScrollable }) => (
    <div
      data-testid="progress-chart-panel"
      data-scrollable={String(graphScrollable)}
    />
  ),
}))

vi.mock('./components/ProgressHistoryTable', () => ({
  default: () => null,
}))

import ProgressPage from './progress'
import SettingsPage from './settings'

afterEach(() => {
  cleanup()
  localStorage.clear()
  authFetch.mockReset()
  authFetch.mockImplementation(defaultAuthFetch)
  progressSummarySpies.getBestPacePoint.mockClear()
  clearExerciseCache()
})

describe('progress and settings preference synchronization', () => {
  it('starts URL-selected progress and exercise-list requests together', async () => {
    let resolveExercises
    authFetch.mockImplementation((path) => {
      if (path === '/exercises') {
        return new Promise((resolve) => {
          resolveExercises = resolve
        })
      }

      if (path === '/workout-logs/progress?exercise_id=bench') {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            progress: [{ date: '2025-01-01', volume: 100, weight: 100, reps: 5 }],
          }),
        })
      }

      throw new Error(`Unexpected request: ${path}`)
    })

    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn().mockImplementation((media) => ({
        matches: false,
        media,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    })

    render(
      <MemoryRouter initialEntries={['/progress/bench']}>
        <Routes>
          <Route path="/progress/:exerciseId" element={<ProgressPage />} />
        </Routes>
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(authFetch).toHaveBeenCalledWith('/exercises')
      expect(authFetch).toHaveBeenCalledWith(
        '/workout-logs/progress?exercise_id=bench'
      )
    })
    resolveExercises({
      ok: true,
      json: async () => ({
        exercises: [{ id: 'bench', name: 'Bench Press', category: 'Push' }],
      }),
    })

    expect(await screen.findByTestId('progress-chart-panel')).toBeTruthy()
    expect(
      authFetch.mock.calls.filter(([path]) =>
        path.startsWith('/workout-logs/progress')
      )
    ).toHaveLength(1)
  })

  it('shows a progress error and retries the failed request', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    let progressCalls = 0
    authFetch.mockImplementation(async (path) => {
      if (path === '/exercises') {
        return {
          ok: true,
          json: async () => ({
            exercises: [{ id: 'bench', name: 'Bench Press', category: 'Push' }],
          }),
        }
      }
      if (path.startsWith('/workout-logs/progress')) {
        progressCalls += 1
        if (progressCalls === 1) return { ok: false }
        return {
          ok: true,
          json: async () => ({
            progress: [{ date: '2025-01-01', volume: 100, weight: 100, reps: 5 }],
          }),
        }
      }
      throw new Error(`Unexpected request: ${path}`)
    })

    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn().mockImplementation((media) => ({
        matches: false,
        media,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    })

    render(
      <MemoryRouter initialEntries={['/progress/bench']}>
        <Routes>
          <Route path="/progress/:exerciseId" element={<ProgressPage />} />
        </Routes>
      </MemoryRouter>
    )

    expect(await screen.findByText('Unable to load progress')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

    expect(await screen.findByTestId('progress-chart-panel')).toBeTruthy()
    expect(progressCalls).toBe(2)
    consoleError.mockRestore()
  })

  it('does not expose failed progress requests for an invalid URL exercise', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    authFetch.mockImplementation(async (path) => {
      if (path === '/exercises') {
        return { ok: true, json: async () => ({ exercises: [] }) }
      }
      return { ok: false, json: async () => ({ detail: 'Exercise not found.' }) }
    })

    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn().mockImplementation((media) => ({
        matches: false,
        media,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    })

    render(
      <MemoryRouter initialEntries={['/progress/missing']}>
        <Routes>
          <Route path="/progress/:exerciseId" element={<ProgressPage />} />
        </Routes>
      </MemoryRouter>
    )

    expect(
      await screen.findByText('Choose an exercise to see your trend.')
    ).toBeTruthy()
    expect(consoleError).not.toHaveBeenCalled()
    expect(
      authFetch.mock.calls.filter(([path]) =>
        path.startsWith('/workout-logs/progress')
      )
    ).toHaveLength(1)
  })

  it('reuses the filtered cardio series across unrelated renders', async () => {
    authFetch.mockImplementation(async (path) => {
      if (path === '/exercises') {
        return {
          ok: true,
          json: async () => ({
            exercises: [{ id: 'run', name: 'Run', category: 'Cardio' }],
          }),
        }
      }
      return {
        ok: true,
        json: async () => ({
          progress: [
            { date: '2025-01-01', duration_seconds: 1500, distance_km: 1 },
          ],
        }),
      }
    })

    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn().mockImplementation((media) => ({
        matches: false,
        media,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    })

    render(
      <MemoryRouter initialEntries={['/progress/run']}>
        <Routes>
          <Route path="/progress/:exerciseId" element={<ProgressPage />} />
        </Routes>
      </MemoryRouter>
    )

    await screen.findByTestId('progress-chart-panel')
    const cardioCalls = () =>
      progressSummarySpies.getBestPacePoint.mock.calls.filter(
        ([, isCardio]) => isCardio
      ).length
    const initialCalls = cardioCalls()

    fireEvent.click(screen.getByRole('button', { name: 'Exercise' }))

    expect(cardioCalls()).toBe(initialCalls)
  })

  it('shows a progress skeleton while the selected exercise is loading', async () => {
    let resolveProgress
    authFetch.mockImplementation(async (path) => {
      if (path === '/exercises') {
        return {
          ok: true,
          json: async () => ({
            exercises: [{ id: 'bench', name: 'Bench Press', category: 'Push' }],
          }),
        }
      }

      return new Promise((resolve) => {
        resolveProgress = resolve
      })
    })

    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn().mockImplementation((media) => ({
        matches: false,
        media,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    })

    render(
      <MemoryRouter initialEntries={['/progress/bench']}>
        <Routes>
          <Route path="/progress/:exerciseId" element={<ProgressPage />} />
        </Routes>
      </MemoryRouter>
    )

    expect(
      await screen.findByRole('status', {
        name: 'Loading progress for Bench Press',
      })
    ).toBeTruthy()
    expect(screen.getByText('Make muscles, not excuses.')).toBeTruthy()
    expect(screen.getByAltText('Make muscles, not excuses.')).toBeTruthy()
    expect(screen.queryByTestId('progress-chart-panel')).toBeNull()

    resolveProgress({
      ok: true,
      json: async () => ({
        progress: [{ date: '2025-01-01', volume: 100, weight: 100, reps: 5 }],
      }),
    })

    expect(await screen.findByTestId('progress-chart-panel')).toBeTruthy()
  })

  it('updates the progress graph when the setting changes in Settings', async () => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn().mockImplementation((media) => ({
        matches: false,
        media,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    })

    render(
      <MemoryRouter initialEntries={['/progress/bench']}>
        <Routes>
          <Route path="/progress/:exerciseId" element={<ProgressPage />} />
        </Routes>
        <SettingsPage />
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(
        screen.getByTestId('progress-chart-panel').getAttribute('data-scrollable')
      ).toBe('false')
    })

    fireEvent.click(screen.getByRole('button', { name: 'Graph' }))
    fireEvent.click(screen.getByRole('switch', { name: 'Use scrollable graph' }))

    await waitFor(() => {
      expect(
        screen.getByTestId('progress-chart-panel').getAttribute('data-scrollable')
      ).toBe('true')
    })
  })
})
