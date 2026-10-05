// Every text of the interface, in French and in English, and the language being used.
// A component gets the texts with:  const { t } = useI18n()

import { useSyncExternalStore } from 'react'
import type { Severity, Status } from './api.ts'
import type { PageId } from './pages/index.ts'

export type Lang = 'fr' | 'en'

// Each language is written under its own name, whatever the language of the interface
export const LANGUAGES: { value: Lang; label: string }[] = [
  { value: 'fr', label: 'Français' },
  { value: 'en', label: 'English' },
]

interface Messages {
  appName: string
  menu: string
  hideMenu: string
  showMenu: string
  pagesLabel: string
  pages: Record<PageId, string>
  comingSoon: string
  pageNotBuilt: string
  settings: string
  theme: string
  themeLight: string
  themeDark: string
  language: string
  views: string
  tiles: Record<'critical' | 'new' | 'acknowledged' | 'closed', { label: string; hint: string }>
  alerts: string
  filters: string
  // What separates the name of a filter from its value: "Sévérité : Toutes", "Severity: All"
  filterSeparator: string
  filterSeverity: string
  filterStatus: string
  filterAttackType: string
  // "All" agrees with the noun in French, so each filter has its own
  allSeverities: string
  allStatuses: string
  allAttackTypes: string
  reset: string
  columns: Record<'detectedAt' | 'attackType' | 'severity' | 'confidence' | 'port' | 'status', string>
  severity: Record<Severity, string>
  status: Record<Status, string>
  apiDown: (error: string) => string
  loadingAlerts: string
  noAlerts: string
  pageSummary: (total: number, page: number, pageCount: number) => string
  previous: string
  next: string
  percent: (value: number) => string
}

const fr: Messages = {
  appName: 'SIEM intelligent',
  menu: 'Menu',
  hideMenu: 'Masquer le menu',
  showMenu: 'Afficher le menu',
  pagesLabel: 'Pages',
  pages: { overview: "Vue d'ensemble", alerts: 'Alertes', logs: 'Journaux', model: 'Modèle' },
  comingSoon: 'À venir',
  pageNotBuilt: "Cette page n'est pas encore construite.",
  settings: 'Paramètres',
  theme: 'Thème',
  themeLight: 'Clair',
  themeDark: 'Sombre',
  language: 'Langue',
  views: 'Vues',
  tiles: {
    critical: { label: 'Critiques', hint: 'Afficher seulement les alertes critiques' },
    new: { label: 'Nouvelles', hint: 'Afficher seulement les alertes nouvelles' },
    acknowledged: { label: 'Prises en charge', hint: 'Afficher seulement les alertes prises en charge' },
    closed: { label: 'Fermées', hint: 'Afficher seulement les alertes fermées' },
  },
  alerts: 'Alertes',
  filters: 'Filtres',
  filterSeparator: ' : ',
  filterSeverity: 'Sévérité',
  filterStatus: 'État',
  filterAttackType: "Type d'attaque",
  allSeverities: 'Toutes',
  allStatuses: 'Tous',
  allAttackTypes: 'Tous',
  reset: 'Réinitialiser',
  columns: {
    detectedAt: 'Détectée le',
    attackType: "Type d'attaque",
    severity: 'Sévérité',
    confidence: 'Confiance',
    port: 'Port',
    status: 'État',
  },
  severity: { critical: 'Critique', high: 'Élevée', medium: 'Moyenne', low: 'Faible' },
  status: { new: 'Nouvelle', acknowledged: 'Prise en charge', closed: 'Fermée' },
  apiDown: (error) => `L'API ne répond pas (${error}). Vérifier que uvicorn est lancé sur le port 8000.`,
  loadingAlerts: 'Chargement des alertes…',
  noAlerts: 'Aucune alerte ne correspond à ces filtres.',
  // In French 0 and 1 are singular
  pageSummary: (total, page, pageCount) => `${total} alerte${total > 1 ? 's' : ''} · page ${page} / ${pageCount}`,
  previous: 'Précédente',
  next: 'Suivante',
  percent: (value) => `${value} %`,
}

const en: Messages = {
  appName: 'Intelligent SIEM',
  menu: 'Menu',
  hideMenu: 'Hide the menu',
  showMenu: 'Show the menu',
  pagesLabel: 'Pages',
  pages: { overview: 'Overview', alerts: 'Alerts', logs: 'Logs', model: 'Model' },
  comingSoon: 'Soon',
  pageNotBuilt: 'This page is not built yet.',
  settings: 'Settings',
  theme: 'Theme',
  themeLight: 'Light',
  themeDark: 'Dark',
  language: 'Language',
  views: 'Views',
  tiles: {
    critical: { label: 'Critical', hint: 'Show only the critical alerts' },
    new: { label: 'New', hint: 'Show only the new alerts' },
    acknowledged: { label: 'Acknowledged', hint: 'Show only the acknowledged alerts' },
    closed: { label: 'Closed', hint: 'Show only the closed alerts' },
  },
  alerts: 'Alerts',
  filters: 'Filters',
  filterSeparator: ': ',
  filterSeverity: 'Severity',
  filterStatus: 'Status',
  filterAttackType: 'Attack type',
  allSeverities: 'All',
  allStatuses: 'All',
  allAttackTypes: 'All',
  reset: 'Reset',
  columns: {
    detectedAt: 'Detected at',
    attackType: 'Attack type',
    severity: 'Severity',
    confidence: 'Confidence',
    port: 'Port',
    status: 'Status',
  },
  severity: { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low' },
  status: { new: 'New', acknowledged: 'Acknowledged', closed: 'Closed' },
  apiDown: (error) => `The API is not responding (${error}). Check that uvicorn is running on port 8000.`,
  loadingAlerts: 'Loading the alerts…',
  noAlerts: 'No alert matches these filters.',
  pageSummary: (total, page, pageCount) => `${total} alert${total === 1 ? '' : 's'} · page ${page} / ${pageCount}`,
  previous: 'Previous',
  next: 'Next',
  percent: (value) => `${value}%`,
}

const MESSAGES: Record<Lang, Messages> = { fr, en }

const STORAGE_KEY = 'siem-lang'

// French unless English was picked on an earlier visit
function readLang(): Lang {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'en' ? 'en' : 'fr'
  } catch {
    return 'fr'
  }
}

let current: Lang = readLang()
const listeners = new Set<() => void>()

// The browser, screen readers and the tab title follow the language too
function applyToDocument() {
  document.documentElement.lang = current
  document.title = MESSAGES[current].appName
}
applyToDocument()

export function setLang(lang: Lang) {
  current = lang
  try {
    localStorage.setItem(STORAGE_KEY, lang)
  } catch {
    // The choice is not remembered when storage is blocked
  }
  applyToDocument()
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

// The language is kept outside React, so every component that calls this hook follows a change at once
export function useI18n() {
  const lang = useSyncExternalStore(subscribe, () => current)
  return { lang, setLang, t: MESSAGES[lang] }
}
