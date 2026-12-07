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

describe('dashboard exercise creation', () => {
  it('keeps the category selector neutral until a category is picked', async () => {
    mocks.authFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ exercises: [] }),
    })

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    )

    const categoryButton = await screen.findByRole('button', { name: 'Category' })
    expect(categoryButton.className).toBe('custom-select-trigger')

    fireEvent.click(categoryButton)
    expect(screen.getByText('Cardio')).toBeTruthy()
    fireEvent.mouseDown(screen.getByText('Pull'))

    expect(categoryButton.className).toBe('custom-select-trigger select-pull')
  })

  it('explains exercise setup and cardio logging when the exercise list is empty', async () => {
    mocks.authFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ exercises: [] }),
    })

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <DashboardPage />
      </MemoryRouter>
    )

    expect(
      await screen.findByText(/choosing a category and name/i)
    ).toBeTruthy()
    expect(screen.getByText(/duration and distance instead of weight and reps/i)).toBeTruthy()
  })

  it('alerts when the exercise already exists', async () => {
    mocks.authFetch.mockImplementation(async (_path, options) => {
      if (options?.method === 'POST') {
        return {
          ok: false,
          status: 409,
          json: async () => ({
            detail: 'An exercise with this name already exists.',
          }),
        }
      }

      return {
        ok: true,
        json: async () => ({ exercises: [] }),
      }
    })
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {})

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <DashboardPage />
      </MemoryRouter>
    )

    fireEvent.click(await screen.findByRole('button', { name: 'Category' }))
    fireEvent.mouseDown(screen.getByText('Pull'))
    const nameInput = await screen.findByPlaceholderText('Exercise name')
    fireEvent.change(nameInput, { target: { value: 'Bench Press' } })
    fireEvent.submit(nameInput.closest('form'))

    await waitFor(() => {
      expect(alert).toHaveBeenCalledWith('exercise already exists')
    })
    expect(mocks.notifyExerciseChange).not.toHaveBeenCalled()
  })

  it('pins an exercise and opens its quick-log form', async () => {
    mocks.authFetch.mockImplementation(async (path, options) => {
      if (path === '/exercises') {
        return {
          ok: true,
          json: async () => ({
            exercises: [
              { id: 'exercise-1', name: 'Bench Press', category: 'Push' },
            ],
          }),
        }
      }
      if (path === '/exercise-favorites') {
        return { ok: true, json: async () => ({ exercise_ids: [] }) }
      }
      if (path === '/exercise-favorites/exercise-1' && options.method === 'PUT') {
        return { ok: true }
      }
      throw new Error(`Unexpected request: ${path}`)
    })

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <DashboardPage />
      </MemoryRouter>
    )

    const pinButton = await screen.findByRole('button', { name: 'Pin Bench Press' })
    fireEvent.click(pinButton)

    const quickLogLink = await screen.findByRole('link', {
      name: 'Quick log Bench Press',
    })
    expect(quickLogLink.getAttribute('href')).toBe('/logworkout')
  })

  it('returns focus to the remove control after dismissing confirmation', async () => {
    mocks.authFetch.mockImplementation(async (path) => {
      if (path === '/exercises') {
        return {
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
        }
      }
      if (path === '/exercise-favorites') {
        return { ok: true, json: async () => ({ exercise_ids: [] }) }
      }
      throw new Error(`Unexpected request: ${path}`)
    })

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <DashboardPage />
      </MemoryRouter>
    )

    const removeButton = await screen.findByRole('button', {
      name: 'Remove Bench Press',
    })
    fireEvent.click(removeButton)
    fireEvent.click(await screen.findByRole('button', { name: 'Keep' }))

    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: 'Remove Bench Press' })
      )
    })
  })
})
