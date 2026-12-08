import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { ThemeProvider, useTheme } from '../context/themeContext'
import BottomNav from './BottomNav'

function ThemeSwitcher() {
  const { setThemePreference } = useTheme()
  return (
    <button onClick={() => setThemePreference('dark')}>
      Switch theme
    </button>
  )
}

afterEach(() => {
  cleanup()
  localStorage.clear()
  document.documentElement.classList.remove('dark')
  document.documentElement.style.colorScheme = ''
  vi.unstubAllGlobals()
})

describe('BottomNav theme changes', () => {
  it('updates its glass surface immediately when the theme changes', () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })))
    vi.stubGlobal('requestAnimationFrame', (callback) => {
      callback()
      return 1
    })
    vi.stubGlobal('cancelAnimationFrame', vi.fn())

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <ThemeProvider>
          <ThemeSwitcher />
          <BottomNav />
        </ThemeProvider>
      </MemoryRouter>
    )

    const lightNav = screen.getByRole('navigation')
    expect(lightNav.getAttribute('data-theme')).toBe('light')

    act(() => fireEvent.click(screen.getByRole('button', { name: 'Switch theme' })))

    const darkNav = screen.getByRole('navigation')
    expect(darkNav.getAttribute('data-theme')).toBe('dark')
    expect(darkNav).toBe(lightNav)
  })
})
