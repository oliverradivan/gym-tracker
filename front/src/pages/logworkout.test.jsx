import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const mocks = vi.hoisted(() => ({
  authFetch: vi.fn(),
  addLog: vi.fn(),
}))

vi.mock('../context/authContext', () => ({
  useAuth: () => ({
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

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  mocks.authFetch.mockReset()
  mocks.addLog.mockReset()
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

  it('saves cardio duration and distance in kilometers', async () => {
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
    mocks.addLog.mockResolvedValue()

    render(
      <MemoryRouter initialEntries={['/logworkout']}>
        <Routes>
          <Route path="/logworkout" element={<LogWorkoutPage />} />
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
