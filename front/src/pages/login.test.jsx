import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'

const mocks = vi.hoisted(() => ({
  handleAuth: vi.fn(),
}))

vi.mock('../context/authContext', () => ({
  useAuth: () => ({
    handleAuth: mocks.handleAuth,
    loading: false,
    message: 'Account created for @newuser. You can now log in.',
    messageType: 'success',
    setMessage: vi.fn(),
  }),
}))

import LoginPage from './login'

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

afterEach(() => {
  cleanup()
  mocks.handleAuth.mockReset()
})

describe('LoginPage', () => {
  it('marks the password field after a failed login attempt', async () => {
    mocks.handleAuth.mockResolvedValue({ success: false })

    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    )

    fireEvent.change(screen.getByPlaceholderText('Username'), {
      target: { value: 'tester' },
    })
    fireEvent.change(screen.getByPlaceholderText('Password'), {
      target: { value: 'wrong-password' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }))

    const passwordInput = screen.getByPlaceholderText('Password')
    await waitFor(() => {
      expect(
        passwordInput.parentElement.classList.contains('login-password-field--error')
      ).toBe(true)
    })
  })

  it('renders account-created confirmations as success notices', () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    )

    const notice = screen.getByRole('status')
    expect(notice.classList.contains('status-message--success')).toBe(true)
    expect(notice.textContent).toBe('Account created for @newuser. You can now log in.')
  })
})
