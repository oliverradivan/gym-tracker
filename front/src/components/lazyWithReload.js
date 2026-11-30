import { lazy } from 'react'

const RELOAD_GUARD_KEY = 'chunk-reload-attempted'

export function lazyWithReload(importer) {
  return lazy(async () => {
    try {
      const module = await importer()
      try {
        sessionStorage.removeItem(RELOAD_GUARD_KEY)
      } catch {
        // Storage may be disabled; the import still works normally.
      }
      return module
    } catch (error) {
      let shouldReload = false
      try {
        shouldReload = sessionStorage.getItem(RELOAD_GUARD_KEY) !== '1'
        if (shouldReload) sessionStorage.setItem(RELOAD_GUARD_KEY, '1')
      } catch {
        // Without storage, don't risk an automatic reload loop.
      }
      if (shouldReload && typeof window !== 'undefined') {
        window.location.reload()
      }
      throw error
    }
  })
}
