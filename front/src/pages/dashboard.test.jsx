import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { clearExerciseCache } from '../lib/exerciseCache'

const mocks = vi.hoisted(() => ({
  authFetch: vi.fn(),
  notifyExerciseChange: vi.fn(),
}))

vi.mock('../context/authContext', () => ({
  useAuth: () => ({
    user: { id: 'user-1', user_metadata: { username: 'tester' } },
    session: { access_token: 'test-token' },
    authFetch: mocks.authFetch,
  }),
}))

vi.mock('../context/WorkoutsContext', () => ({
  useWorkouts: () => ({
    dashboardSessions: [],
    dashboardLoading: false,
    dashboardError: '',
    totalDaysExercised: 0,
    loading: false,
    notifyExerciseChange: mocks.notifyExerciseChange,
  }),
}))

import DashboardPage from './dashboard'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  mocks.authFetch.mockReset()
  mocks.notifyExerciseChange.mockReset()
  clearExerciseCache()
})

beforeEach(() => {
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
})

describe('dashboard exercise viewing', () => {
  it('links to the editor when there are no custom exercises', async () => {
    mocks.authFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ exercises: [] }),
    })

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <DashboardPage />
      </MemoryRouter>
    )

    const greeting = screen.getByRole('heading', { level: 1 })
    const mascot = screen.getByAltText('Hamster lifting weights')
    expect(mascot.getAttribute('src')).toBe('/logo_video.webp')
    expect(greeting.nextElementSibling.classList.contains('dash-header-footer')).toBe(true)
    expect(mascot.parentElement.classList.contains('dash-header-footer')).toBe(true)

    expect(
      await screen.findByText(/add exercises in the/i)
    ).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Exercise Editor' }).getAttribute('href'))
      .toBe('/settings')
    expect(screen.getByText(/you currently have no exercises/i)).toBeTruthy()
  })

  it('hides built-in Cardio and keeps the empty state visible', async () => {
    mocks.authFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        exercises: [{ id: 'cardio', name: 'Cardio', category: 'Cardio' }],
      }),
    })

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <DashboardPage />
      </MemoryRouter>
    )

    expect(await screen.findByText(/add exercises in the/i)).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Cardio' })).toBeNull()
    expect(screen.getByText(/you currently have no exercises/i)).toBeTruthy()
  })

  it('shows exercises without star, delete, or create controls', async () => {
    mocks.authFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        exercises: [
          {
            id: 'exercise-1',
            name: 'Bench Press',
            category: 'Push',
            created_by: 'user-1',
          },
        ],
      }),
    })

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <DashboardPage />
      </MemoryRouter>
    )

    expect(await screen.findByRole('link', { name: 'Bench Press' })).toBeTruthy()
    expect(screen.queryByText(/add exercises in the/i)).toBeNull()
    expect(screen.queryByRole('button', { name: /pin|unpin|remove|delete/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /add exercise/i })).toBeNull()
    expect(mocks.authFetch.mock.calls.every(([path]) => path === '/exercises')).toBe(true)
    expect(mocks.authFetch).toHaveBeenCalledWith('/exercises', expect.any(Object))
  })
})
