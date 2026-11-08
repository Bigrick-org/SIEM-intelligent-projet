// What the assistant is asked about (components/Assistant.tsx): the page shown, the item open on it, the filters
// of its list. The page of the alerts publishes its filters here while it is shown; the others are read from the
// address.

import { useSyncExternalStore } from 'react'
import type { AlertFilters, ChatScope } from './api.ts'
import { linkedIncidentFilters, useCurrentPage, useHash, useOpenAlert, useOpenIncident, useOpenReport } from './pages/index.ts'

let alertFilters: AlertFilters | null = null
const listeners = new Set<() => void>()

export function publishAlertFilters(filters: AlertFilters | null) {
  alertFilters = filters
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

// The filters as the API takes them: only those set
function given(filters: object): Record<string, string | number | boolean> {
  return Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== undefined && value !== null && value !== ''))
}

export function useAssistantScope(): ChatScope {
  const page = useCurrentPage().id
  const hash = useHash()
  const alert = useOpenAlert()
  const incident = useOpenIncident()
  const report = useOpenReport()
  const filters = useSyncExternalStore(subscribe, () => alertFilters)
  switch (page) {
    case 'alerts':
      return alert !== null ? { page: 'alert', id: alert } : { page: 'alerts', filters: given(filters ?? {}) }
    case 'incidents':
      return incident !== null ? { page: 'incident', id: incident } : { page: 'incidents', filters: given(linkedIncidentFilters(hash) ?? {}) }
    case 'reports':
      return report !== null ? { page: 'report', id: report } : { page: 'reports' }
    default:
      return { page }
  }
}

// The conversation of a scope is kept apart from the others: one per alert, one per incident, one per page
export function scopeKey(scope: ChatScope) {
  return scope.id === undefined ? scope.page : `${scope.page}:${scope.id}`
}
