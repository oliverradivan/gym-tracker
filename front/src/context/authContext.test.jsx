import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider, useAuth } from './authContext'
import { clearExerciseCache, getCachedExercises } from '../lib/exerciseCache'

const AUTH_STORAGE_KEY = 'workout-tracker-auth'
const user = { id: 'user-1', user_metadata: { username: 'tester' } }

function seedSession() {
  const session = {
    access_token: 'expired-access-token',
    refresh_token: 'refresh-token',
    expires_at: Math.floor(Date.now() / 1000) + 3600,
  }
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({ user, session }))
}

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  clearExerciseCache()
})

describe('authFetch session recovery', () => {
  it('clears cached exercise lists on login, logout, and account switches', async () => {
    const firstAccountLoader = vi.fn(async () => [{ id: 'old' }])
    await getCachedExercises('user-1', firstAccountLoader)

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({
          user: { id: 'user-2', user_metadata: { username: 'other' } },
          session: { access_token: 'other-token' },
        }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      )
    )

    const { result } = renderHook(() => useAuth(), {
      wrapper: AuthProvider,
    })
    await act(async () => {
      await result.current.handleAuth(
        { username: 'other', password: 'long-password' },
        'login'
      )
    })

    const reloadedAccountList = [{ id: 'fresh' }]
    await expect(getCachedExercises('user-1', async () => reloadedAccountList))
      .resolves.toBe(reloadedAccountList)
    expect(firstAccountLoader).toHaveBeenCalledOnce()

    await getCachedExercises('user-2', async () => [{ id: 'second-account' }])
    act(() => result.current.handleLogout())

    const afterLogoutList = [{ id: 'after-logout' }]
    await expect(getCachedExercises('user-2', async () => afterLogoutList))
      .resolves.toBe(afterLogoutList)
  })

  it('clears cached exercise lists when the current user changes', async () => {
    await getCachedExercises('user-1', async () => [{ id: 'old' }])

    const { result } = renderHook(() => useAuth(), {
      wrapper: AuthProvider,
    })
    act(() => result.current.setUser({ id: 'user-2' }))

    await waitFor(() => {
      expect(result.current.user?.id).toBe('user-2')
    })

    const freshList = [{ id: 'fresh' }]
    await expect(getCachedExercises('user-1', async () => freshList))
      .resolves.toBe(freshList)
  })

  it('marks successful registration messages as success notices', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ username: 'newuser' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      )
    )

    const { result } = renderHook(() => useAuth(), {
      wrapper: AuthProvider,
    })

    await act(async () => {
      await result.current.handleAuth(
        { username: 'newuser', email: 'newuser@example.com', password: 'long-password' },
        'register'
      )
    })

    expect(result.current.message).toBe(
      'Account created for @newuser. You can now log in.'
    )
    expect(result.current.messageType).toBe('success')
  })

  it('refreshes and retries a request once after an expired-token response', async () => {
    seedSession()
    const refreshedSession = {
      access_token: 'fresh-access-token',
      refresh_token: 'new-refresh-token',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    }
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ user, session: refreshedSession }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }))
      .mockResolvedValueOnce(new Response('ok', { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    const { result } = renderHook(() => useAuth(), {
      wrapper: AuthProvider,
    })

    let response
    await act(async () => {
      response = await result.current.authFetch('/private')
    })

    expect(response.status).toBe(200)
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer expired-access-token')
    expect(fetchMock.mock.calls[2][1].headers.Authorization).toBe('Bearer fresh-access-token')
  })

  it('logs the user out when the refresh attempt fails', async () => {
    seedSession()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
    vi.stubGlobal('fetch', fetchMock)

    const { result } = renderHook(() => useAuth(), {
      wrapper: AuthProvider,
    })

    await act(async () => {
      await expect(result.current.authFetch('/private')).rejects.toThrow(
        'Session expired. Please log in again.'
      )
    })

    await waitFor(() => {
      expect(result.current.user).toBeNull()
      expect(result.current.session).toBeNull()
    })
    expect(localStorage.getItem(AUTH_STORAGE_KEY)).toBeNull()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
