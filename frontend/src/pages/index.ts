// The pages listed in the menu of the side panel. Their names, in each language, are in i18n.ts.

import {
  IconAlertTriangle,
  IconBriefcase,
  IconHistory,
  IconLayoutDashboard,
  IconRadar2,
  IconReportAnalytics,
  IconSettings,
  type TablerIcon,
} from '@tabler/icons-react'
import { useSyncExternalStore } from 'react'
import type { IncidentKind, Status } from '../api.ts'

export type PageId = 'dashboard' | 'incidents' | 'alerts' | 'detection' | 'reports' | 'journal' | 'settings'

export interface Page {
  id: PageId
  // What follows "#/" in the address bar
  path: string
  icon: TablerIcon
  // At the bottom of the menu, apart from the pages of the work
  footer?: boolean
}

export const PAGES: Page[] = [
  { id: 'dashboard', path: 'tableau-de-bord', icon: IconLayoutDashboard },
  { id: 'incidents', path: 'incidents', icon: IconBriefcase },
  { id: 'alerts', path: 'alertes', icon: IconAlertTriangle },
  { id: 'detection', path: 'detection', icon: IconRadar2 },
  { id: 'reports', path: 'rapports', icon: IconReportAnalytics },
  { id: 'journal', path: 'journal', icon: IconHistory },
  { id: 'settings', path: 'reglages', icon: IconSettings, footer: true },
]

// The pages listed in the menu, and the one at its bottom
export const MENU_PAGES = PAGES.filter((page) => !page.footer)
export const FOOTER_PAGES = PAGES.filter((page) => page.footer)

function page(id: PageId) {
  return PAGES.find((candidate) => candidate.id === id)!
}

// Shown when the address names no page: the first one of the menu
const DEFAULT_PAGE = PAGES[0]

export function pageHref(page: Page) {
  return `#/${page.path}`
}

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

export function useHash() {
  return useSyncExternalStore(subscribe, () => window.location.hash)
}

// The page named by the address bar. The menu items are plain links, so back, forward and reload work.
// "#/alertes/42" is still the page of the alerts, with one alert open over it; "#/alertes?incident=12" is the
// page of the alerts with a filter.
export function useCurrentPage(): Page {
  const hash = useHash()
  return PAGES.find((candidate) => {
    const href = pageHref(candidate)
    return hash === href || hash.startsWith(`${href}/`) || hash.startsWith(`${href}?`)
  }) ?? DEFAULT_PAGE
}

// The item of a page open in its own view over the list ("#/incidents/12"), if the address names one
function openItem(hash: string, id: PageId): number | null {
  const prefix = `${pageHref(page(id))}/`
  const item = hash.startsWith(prefix) ? hash.slice(prefix.length) : ''
  return /^\d+$/.test(item) ? Number(item) : null
}

// The address of one alert, open in its own view over the list
export function alertHref(id: number) {
  return `${pageHref(page('alerts'))}/${id}`
}

export function useOpenAlert(): number | null {
  return openItem(useHash(), 'alerts')
}

export function incidentHref(id: number) {
  return `${pageHref(page('incidents'))}/${id}`
}

export function useOpenIncident(): number | null {
  return openItem(useHash(), 'incidents')
}

export function reportHref(id: number) {
  return `${pageHref(page('reports'))}/${id}`
}

export function useOpenReport(): number | null {
  return openItem(useHash(), 'reports')
}

// Show another address, as a link would
export function navigate(href: string) {
  if (href !== window.location.hash) window.location.hash = href
}

// The filters of the list of the alerts that other pages link to: the alerts of an incident, the closed alerts
// drawn for a check, the alerts of one signature
export interface LinkedAlertFilters {
  incident?: number
  review?: 'waiting' | 'checked'
  signature?: string
}

function withQuery(id: PageId, params: URLSearchParams) {
  const href = pageHref(page(id))
  const query = params.toString()
  return query ? `${href}?${query}` : href
}

// The query of an address of the list of a page, or null for an address that is not that list
function listQuery(hash: string, id: PageId) {
  const href = pageHref(page(id))
  if (hash !== href && !hash.startsWith(`${href}?`)) return null
  return new URLSearchParams(hash.slice(href.length + 1))
}

export function alertsHref(filters: LinkedAlertFilters) {
  const params = new URLSearchParams()
  if (filters.incident !== undefined) params.set('incident', String(filters.incident))
  if (filters.review) params.set('review', filters.review)
  if (filters.signature) params.set('signature', filters.signature)
  return withQuery('alerts', params)
}

// The filters an address of the list of the alerts gives, or null for an address that is not that list
export function linkedAlertFilters(hash: string): LinkedAlertFilters | null {
  const params = listQuery(hash, 'alerts')
  if (!params) return null
  const incident = params.get('incident')
  const review = params.get('review')
  return {
    incident: incident && /^\d+$/.test(incident) ? Number(incident) : undefined,
    review: review === 'waiting' || review === 'checked' ? review : undefined,
    signature: params.get('signature') || undefined,
  }
}

// The filters of the list of the incidents: its kind, and its state (all of them, or only the open ones, the default)
export interface LinkedIncidentFilters {
  kind?: IncidentKind
  status?: Status | 'open' | 'all'
}

const KINDS: IncidentKind[] = ['attack', 'burst', 'new_signature', 'other']
const STATES = ['new', 'acknowledged', 'closed', 'open', 'all']

export function incidentsHref(filters: LinkedIncidentFilters) {
  const params = new URLSearchParams()
  if (filters.kind) params.set('kind', filters.kind)
  if (filters.status && filters.status !== 'open') params.set('status', filters.status)
  return withQuery('incidents', params)
}

export function linkedIncidentFilters(hash: string): LinkedIncidentFilters | null {
  const params = listQuery(hash, 'incidents')
  if (!params) return null
  const kind = params.get('kind') as IncidentKind | null
  const status = params.get('status') ?? 'open'
  return {
    kind: kind && KINDS.includes(kind) ? kind : undefined,
    status: STATES.includes(status) ? (status as LinkedIncidentFilters['status']) : 'open',
  }
}

// The address shown before the current one: the page of an alert opened from an incident goes back to the incident
let previousHash = ''
let currentHash = window.location.hash
window.addEventListener('hashchange', () => {
  previousHash = currentHash
  currentHash = window.location.hash
})

export function previousAddress() {
  return previousHash
}

// The incident an address shows, if it is the page of one
export function incidentOf(hash: string) {
  return openItem(hash, 'incidents')
}

// The address of the list of a page as it was last shown, with its filters: the key back from an item returns to it
const lastLists = new Map<PageId, string>()

export function rememberList(id: PageId, hash: string) {
  lastLists.set(id, hash)
}

export function listHref(id: PageId) {
  return lastLists.get(id) ?? pageHref(page(id))
}
