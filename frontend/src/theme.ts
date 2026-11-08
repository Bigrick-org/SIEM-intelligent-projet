import { useSyncExternalStore } from 'react'

export type Theme = 'dark' | 'light'

const STORAGE_KEY = 'siem-theme'

function readTheme(): Theme {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

// One theme for the whole page, chosen on the Settings page and read wherever it matters (like the language)
let current: Theme = readTheme()
const listeners = new Set<() => void>()

// The colors of each theme are defined in index.css under [data-theme]
function apply(theme: Theme) {
  document.documentElement.dataset.theme = theme
}

apply(current)

export function setTheme(theme: Theme) {
  current = theme
  apply(theme)
  try {
    localStorage.setItem(STORAGE_KEY, theme)
  } catch {
    // The choice is not remembered when storage is blocked
  }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, () => current)
  return { theme, setTheme }
}
