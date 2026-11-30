import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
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
  it('prefills the most recent strength entry when repeating it', async () => {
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
              repeatEntry: {
                exercise_id: 'exercise-1',
                weight: 50,
                reps: 8,
              },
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
      expect(screen.getByLabelText('Weight (kg/notches)').value).toBe('50')
      expect(screen.getByLabelText('Reps').value).toBe('8')
    })
  })
})
