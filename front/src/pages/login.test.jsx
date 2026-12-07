import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../context/authContext', () => ({
  useAuth: () => ({
    handleAuth: vi.fn(),
    loading: false,
    message: 'Account created for @newuser. You can now log in.',
    messageType: 'success',
    setMessage: vi.fn(),
  }),
}))

import LoginPage from './login'

describe('LoginPage status message', () => {
  it('renders account-created confirmations as success notices', () => {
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
