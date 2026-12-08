import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const mocks = vi.hoisted(() => ({
  useWorkouts: vi.fn(),
}))

vi.mock('../context/WorkoutsContext', () => ({
  useWorkouts: () => mocks.useWorkouts(),
}))

import HistoryPage from './history'

beforeEach(() => {
  mocks.useWorkouts.mockReset()
  mocks.useWorkouts.mockReturnValue({
    sessions: [],
    loading: true,
    sessionsError: '',
    loadSessions: vi.fn(),
    deleteLog: vi.fn(),
  })
})

afterEach(() => {
  cleanup()
})

describe('history loading skeleton', () => {
  it('renders session-shaped placeholders while history loads', () => {
    const { container } = render(
      <MemoryRouter>
        <HistoryPage />
      </MemoryRouter>
    )

    expect(
      screen.getByRole('status', { name: 'Loading your history' })
    ).toBeTruthy()
    expect(screen.getByText('Make muscles, not excuses.')).toBeTruthy()
    expect(screen.getByAltText('Make muscles, not excuses.')).toBeTruthy()
    expect(container.querySelectorAll('.history-skeleton-session')).toHaveLength(3)
    expect(container.querySelectorAll('.history-skeleton-entry-main')).toHaveLength(7)
  })

  it('shows a labeled hamster loader while a workout is being deleted', async () => {
    let resolveDelete
    const deleteLog = vi.fn(
      () => new Promise((resolve) => {
        resolveDelete = resolve
      }),
    )
    mocks.useWorkouts.mockReturnValue({
      sessions: [{
        date: '2026-10-06',
        total_volume: 100,
        entries: [{
          log_id: 'log-1',
          exercise_id: 'exercise-1',
          exercise_name: 'Bench Press',
          category: 'Push',
          weight: 50,
          reps: 2,
          volume: 100,
        }],
      }],
      loading: false,
      sessionsError: '',
      loadSessions: vi.fn(),
      deleteLog,
    })

    const { container } = render(
      <MemoryRouter initialEntries={['/history']}>
        <HistoryPage />
      </MemoryRouter>
    )

    fireEvent.click(screen.getByRole('button', { name: 'Delete Bench Press workout' }))

    expect(deleteLog).toHaveBeenCalledWith('log-1')
    expect(screen.getByRole('status', { name: 'Deleting workout' })).toBeTruthy()
    expect(container.querySelector('.delete-spinner-wheel')).toBeTruthy()

    resolveDelete()
    expect(await screen.findByText('Workout deleted successfully.')).toBeTruthy()
  })
})
