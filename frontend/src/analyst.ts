// The name of the analyst who uses this browser. Their actions on the alerts are signed with it (backend/actions.py).
// It is set in the settings of the menu and kept in the browser, like the language.

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'
import { postAction, postIncidentAction, type ActionRequest, type IncidentActionRequest } from './api.ts'

const STORAGE_KEY = 'siem-analyst'

function read() {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? ''
  } catch {
    return ''
  }
}

let current = read()
const listeners = new Set<() => void>()

export function setAnalyst(name: string) {
  current = name
  try {
    localStorage.setItem(STORAGE_KEY, name)
  } catch {
    // The name is not remembered when storage is blocked
  }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useAnalyst() {
  return useSyncExternalStore(subscribe, () => current)
}

// Every view that counts the alerts or the incidents: read again once an analyst changed some
const COUNTING_VIEWS = ['alerts', 'incidents', 'stats', 'dashboard', 'triage', 'activity']

// An action on an alert, signed with the name of the analyst. Once done, the alert shows its new state, and every
// view that counts the alerts is read again, its incident too.
export function useAlertAction(alertId: number) {
  const queryClient = useQueryClient()
  const analyst = useAnalyst()
  return useMutation({
    mutationFn: (request: Omit<ActionRequest, 'analyst'>) => postAction(alertId, { ...request, analyst: analyst.trim() }),
    onSuccess: (result) => {
      queryClient.setQueryData(['alert', alertId], result.alert)
      for (const key of [...COUNTING_VIEWS, 'incident']) {
        void queryClient.invalidateQueries({ queryKey: [key] })
      }
    },
  })
}

// An action on every alert of an incident, signed the same way
export function useIncidentAction(incidentId: number) {
  const queryClient = useQueryClient()
  const analyst = useAnalyst()
  return useMutation({
    mutationFn: (request: Omit<IncidentActionRequest, 'analyst'>) =>
      postIncidentAction(incidentId, { ...request, analyst: analyst.trim() }),
    onSuccess: (result) => {
      queryClient.setQueryData(['incident', incidentId], result.incident)
      for (const key of [...COUNTING_VIEWS, 'alert']) {
        void queryClient.invalidateQueries({ queryKey: [key] })
      }
    },
  })
}
