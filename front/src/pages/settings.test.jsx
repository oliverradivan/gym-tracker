import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const mocks = vi.hoisted(() => ({
  authFetch: vi.fn(),
  notifyExerciseChange: vi.fn(),
}))

vi.mock('../context/authContext', () => ({
  useAuth: () => ({
    user: { id: 'user-1', user_metadata: { username: 'tester' } },
    session: { access_token: 'test-token' },
    authFetch: mocks.authFetch,
    setUser: vi.fn(),
    handleLogout: vi.fn(),
  }),
}))

vi.mock('../context/WorkoutsContext', () => ({
  useWorkouts: () => ({ notifyExerciseChange: mocks.notifyExerciseChange }),
}))

vi.mock('../context/themeContext', () => ({
  useTheme: () => ({
    themePreference: 'light',
    setThemePreference: vi.fn(),
  }),
}))

import SettingsPage from './settings'

function jsonResponse(data, ok = true) {
  return { ok, text: async () => JSON.stringify(data) }
}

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

  mocks.authFetch.mockImplementation(async (path, options = {}) => {
    if (path === '/exercises' && !options.method) {
      return jsonResponse({
        exercises: [{ id: 'exercise-1', name: 'Treadmill', category: 'Cardio' }],
      })
    }
    if (path === '/exercises/exercise-1' && options.method === 'PATCH') {
      return jsonResponse({
        exercise: {
          id: 'exercise-1',
          name: 'Run',
          category: 'Pull',
        },
      })
    }
    if (path === '/exercises/exercise-1' && options.method === 'DELETE') {
      return jsonResponse({ message: 'Exercise deleted successfully.' })
    }
    throw new Error(`Unexpected request: ${path}`)
  })
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  mocks.authFetch.mockReset()
  mocks.notifyExerciseChange.mockReset()
})

describe('settings exercise editor', () => {
  it('loads exercises and supports renaming and deleting them', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)

    render(
      <MemoryRouter>
        <SettingsPage />
      </MemoryRouter>
    )

    fireEvent.click(screen.getByRole('button', { name: 'Exercise Editor' }))
    await screen.findByText('Treadmill')

    fireEvent.click(screen.getByRole('button', { name: 'Edit Treadmill' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Edit Treadmill' }), {
      target: { value: 'Run' },
    })
    fireEvent.change(screen.getByRole('combobox', { name: 'Edit category for Treadmill' }), {
      target: { value: 'Pull' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save Treadmill' }))

    await screen.findByText('Run')
    expect(mocks.authFetch).toHaveBeenCalledWith(
      '/exercises/exercise-1',
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ name: 'Run', category: 'Pull' }),
      })
    )

    fireEvent.click(screen.getByRole('button', { name: 'Delete Run' }))
    expect(confirm).toHaveBeenCalled()
    await waitFor(() => {
      expect(screen.getByText(/haven't added any exercises yet/i)).toBeTruthy()
    })
    expect(mocks.notifyExerciseChange).toHaveBeenCalledTimes(2)
  })
})
