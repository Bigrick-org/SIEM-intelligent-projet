// The pages listed in the menu of the side panel. Their names, in each language, are in i18n.ts.

import { IconAlertTriangle, IconBrain, IconLayoutDashboard, IconLogs, type TablerIcon } from '@tabler/icons-react'
import { useSyncExternalStore } from 'react'

export type PageId = 'overview' | 'alerts' | 'logs' | 'model'

export interface Page {
  id: PageId
  // What follows "#/" in the address bar
  path: string
  icon: TablerIcon
  // False until the page is built: the menu says so and the page shows a placeholder
  ready: boolean
}

export const PAGES: Page[] = [
  { id: 'overview', path: 'vue-d-ensemble', icon: IconLayoutDashboard, ready: false },
  { id: 'alerts', path: 'alertes', icon: IconAlertTriangle, ready: true },
  { id: 'logs', path: 'journaux', icon: IconLogs, ready: false },
  { id: 'model', path: 'modele', icon: IconBrain, ready: false },
]

// Shown when the address names no page
const DEFAULT_PAGE = PAGES.find((page) => page.id === 'alerts')!

export function pageHref(page: Page) {
  return `#/${page.path}`
}

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

// The page named by the address bar. The menu items are plain links, so back, forward and reload work.
export function useCurrentPage(): Page {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash)
  return PAGES.find((page) => pageHref(page) === hash) ?? DEFAULT_PAGE
}
