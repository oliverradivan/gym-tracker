import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { clearExerciseCache } from '../lib/exerciseCache'

const mocks = vi.hoisted(() => ({
  authFetch: vi.fn(),
  addLog: vi.fn(),
}))

vi.mock('../context/authContext', () => ({
  useAuth: () => ({
    user: { id: 'user-1' },
    session: { access_token: 'test-token' },
    authFetch: mocks.authFetch,
    setMessage: vi.fn(),
  }),
}))

vi.mock('../context/WorkoutsContext', () => ({
  useWorkouts: () => ({
    addLog: mocks.addLog,
    exerciseVersion: 0,
  }),
}))

import LogWorkoutPage from './logworkout'

function CurrentPath() {
  const location = useLocation()
  return <span data-testid="current-path">{location.pathname}</span>
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  mocks.authFetch.mockReset()
  mocks.addLog.mockReset()
  clearExerciseCache()
})

describe('log workout presets', () => {
  it('prefills an exercise selected from the dashboard', async () => {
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
    mocks.authFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        exercises: [
          { id: 'exercise-1', name: 'Bench Press', category: 'Push' },
        ],
      }),
    })

    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: '/logworkout',
            state: {
              exerciseId: 'exercise-1',
            },
          },
        ]}
      >
        <Routes>
          <Route path="/logworkout" element={<LogWorkoutPage />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(await screen.findByRole('button', { name: /Bench Press/ })).toBeTruthy()
    await waitFor(() => {
      expect(screen.getByLabelText('Weight (kg/notches)').value).toBe('')
      expect(screen.getByLabelText('Reps').value).toBe('')
    })
  })

  it('saves cardio details, flashes green, and navigates to History', async () => {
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
    mocks.authFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        exercises: [
          { id: 'run-1', name: 'Running', category: 'Cardio' },
        ],
      }),
    })
    let resolveAddLog
    mocks.addLog.mockImplementation(
      () => new Promise((resolve) => {
        resolveAddLog = resolve
      }),
    )

    render(
      <MemoryRouter initialEntries={['/logworkout']}>
        <CurrentPath />
        <Routes>
          <Route path="/logworkout" element={<LogWorkoutPage />} />
          <Route path="/history" element={<h1>Workout history</h1>} />
        </Routes>
      </MemoryRouter>,
    )

    fireEvent.click(await screen.findByRole('button', { name: 'Select an exercise' }))
    fireEvent.mouseDown(screen.getByRole('option', { name: 'Running' }))
    fireEvent.change(await screen.findByLabelText('Minutes'), {
      target: { value: '25' },
    })
    fireEvent.click(screen.getByRole('button', { name: '5 km' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save workout' }))

    await waitFor(() => {
      expect(mocks.addLog).toHaveBeenCalledWith(
        expect.objectContaining({
          exercise_id: 'run-1',
          duration_seconds: 1500,
          distance_km: 5,
        }),
      )
    })

    const saveAction = document.querySelector('.save-action')
    const saveButton = screen.getByRole('button', { name: 'Saving workout' })
    expect(saveAction.classList.contains('is-saving')).toBe(true)
    expect(
      saveButton.querySelector('.save-spinner').getAttribute('aria-hidden'),
    ).toBe('false')

    resolveAddLog()
    await screen.findByText('Workout saved!')
    expect(
      document.querySelector('.page-background')?.getAttribute('data-success-flash'),
    ).toBe('true')
    expect(saveAction.classList.contains('is-success')).toBe(true)
    expect(
      saveButton.querySelector('.save-success-mark').getAttribute('aria-hidden'),
    ).toBe('false')

    await waitFor(() => {
      expect(saveAction.classList.contains('is-saving')).toBe(false)
      expect(saveAction.classList.contains('is-success')).toBe(false)
    })
    expect(screen.getByRole('button', { name: 'Save workout' })).toBeTruthy()

    await act(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 1200))
    })
    await waitFor(() => {
      expect(screen.getByTestId('current-path').textContent).toBe('/history')
    })
    expect(
      await screen.findByRole('heading', { name: 'Workout history' }, { timeout: 2000 }),
    ).toBeTruthy()
  })

  it('offers only the supported cardio distances', async () => {
    mocks.authFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        exercises: [{ id: 'cardio', name: 'Cardio', category: 'Cardio' }],
      }),
    })

    render(
      <MemoryRouter initialEntries={['/logworkout']}>
        <Routes>
          <Route path="/logworkout" element={<LogWorkoutPage />} />
        </Routes>
      </MemoryRouter>,
    )

    fireEvent.click(await screen.findByRole('button', { name: 'Select an exercise' }))
    fireEvent.mouseDown(screen.getByRole('option', { name: 'Cardio' }))

    expect(screen.getAllByRole('button', { name: / km$/ })).toHaveLength(8)
  })
})
