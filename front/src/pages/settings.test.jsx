import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { clearExerciseCache } from '../lib/exerciseCache'

const mocks = vi.hoisted(() => ({
  authFetch: vi.fn(),
  notifyExerciseChange: vi.fn(),
  sortExercisesByCategory: vi.fn(),
}))

vi.mock('../utils/exerciseSorting', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    sortExercisesByCategory: (...args) => {
      mocks.sortExercisesByCategory(...args)
      return actual.sortExercisesByCategory(...args)
    },
  }
})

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
  mocks.sortExercisesByCategory.mockClear()
  clearExerciseCache()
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

    expect(screen.getByText('Treadmill').closest('li').style.getPropertyValue(
      '--exercise-category-color'
    )).toBe('var(--exercise-category-cardio)')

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
      expect(screen.getByText('No exercises yet.')).toBeTruthy()
    })
    expect(mocks.notifyExerciseChange).toHaveBeenCalledTimes(2)
  })

  it('orders exercises by category', async () => {
    mocks.authFetch.mockResolvedValue(jsonResponse({
      exercises: [
        { id: 'built-in-cardio', name: 'Cardio', category: 'Cardio' },
        { id: 'push', name: 'Bench Press', category: 'Push' },
        { id: 'cardio', name: 'Run', category: 'Cardio' },
        { id: 'leg', name: 'Squat', category: 'Leg' },
        { id: 'other', name: 'Stretch', category: 'Other' },
        { id: 'pull', name: 'Row', category: 'Pull' },
      ],
    }))

    render(
      <MemoryRouter>
        <SettingsPage />
      </MemoryRouter>
    )

    fireEvent.click(screen.getByRole('button', { name: 'Exercise Editor' }))
    await screen.findByText('Bench Press')

    expect(
      screen.getAllByRole('listitem').map((item) => item.dataset.category)
    ).toEqual(['Cardio', 'Leg', 'Other', 'Pull', 'Push'])
    expect(screen.getByText('Run').closest('li').textContent).not.toContain('Cardio')
    expect(
      screen.queryByRole('listitem', { name: 'Cardio, Cardio category' })
    ).toBeNull()
  })

  it('does not re-sort exercises when unrelated editor state changes', async () => {
    render(
      <MemoryRouter initialEntries={[{
        pathname: '/settings',
        state: { activeTab: 'exercises' },
      }]}>
        <SettingsPage />
      </MemoryRouter>
    )

    await screen.findByText('Treadmill')
    const sortCalls = mocks.sortExercisesByCategory.mock.calls.length

    fireEvent.click(screen.getByRole('button', { name: 'Category' }))
    fireEvent.click(screen.getByRole('option', { name: 'Pull' }))

    expect(mocks.sortExercisesByCategory).toHaveBeenCalledTimes(sortCalls)
  })

  it('creates exercises in the editor', async () => {
    mocks.authFetch.mockImplementation(async (path, options = {}) => {
      if (path === '/exercises' && options.method === 'POST') {
        return jsonResponse({
          exercise: { id: 'exercise-2', name: 'Cycling', category: 'Pull' },
        })
      }
      if (path === '/exercises' && !options.method) {
        return jsonResponse({ exercises: [] })
      }
      throw new Error(`Unexpected request: ${path}`)
    })

    render(
      <MemoryRouter initialEntries={[{
        pathname: '/settings',
        state: { activeTab: 'exercises' },
      }]}>
        <SettingsPage />
      </MemoryRouter>
    )

    expect(screen.getByRole('heading', { name: 'Add exercise' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'List of exercises' })).toBeTruthy()
    expect(screen.queryByText(/Manage your personal exercise list/)).toBeNull()

    const exerciseNameInput = await screen.findByRole('textbox', {
      name: 'Exercise name',
    })
    expect(exerciseNameInput.disabled).toBe(true)

    const categoryPicker = screen.getByRole('button', { name: 'Category' })
    fireEvent.click(categoryPicker)
    expect(screen.queryByRole('option', { name: 'Cardio' })).toBeNull()
    expect(
      screen.getByRole('option', { name: 'Push' }).style.getPropertyValue(
        '--exercise-category-color'
      )
    ).toBe('var(--exercise-category-push)')
    fireEvent.click(screen.getByRole('option', { name: 'Pull' }))
    expect(exerciseNameInput.disabled).toBe(false)
    expect(categoryPicker.parentElement.style.getPropertyValue(
      '--exercise-category-color'
    )).toBe('var(--exercise-category-pull)')
    fireEvent.change(exerciseNameInput, {
      target: { value: 'Cycling' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Add exercise' }))

    await screen.findByText('Cycling')
    expect(mocks.authFetch).toHaveBeenCalledWith(
      '/exercises',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ name: 'Cycling', category: 'Pull' }),
      })
    )
    expect(mocks.notifyExerciseChange).toHaveBeenCalled()
  })
})
