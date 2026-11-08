// How numbers, moments, durations and the names of the attacks are written, in the language of the interface

import type { Lang } from './i18n.ts'

const NUMBERS: Record<Lang, Intl.NumberFormat> = {
  fr: new Intl.NumberFormat('fr-CA'),
  en: new Intl.NumberFormat('en-CA'),
}

// 265 012 in French, 265,012 in English
export function formatNumber(value: number, lang: Lang) {
  return NUMBERS[lang].format(value)
}

// A share: "25 %", and one decimal under 10 % so that a small share does not read as nothing ("0,4 %")
export function formatShare(fraction: number, lang: Lang) {
  const digits = fraction > 0 && fraction < 0.1 ? 1 : 0
  return new Intl.NumberFormat(lang === 'fr' ? 'fr-CA' : 'en-CA', { style: 'percent', maximumFractionDigits: digits })
    .format(fraction)
}

// 2026-10-17 18:11:04, in the time zone of the browser
export function formatDateTime(iso: unknown) {
  if (typeof iso !== 'string') return null
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? iso : `${date.toLocaleDateString('fr-CA')} ${date.toLocaleTimeString('en-GB')}`
}

// A length of time, to the minute: "4 min", "2 h 14", "3 j 4 h" ("2 h 14 min", "3 d 4 h" in English)
export function formatDuration(seconds: number, lang: Lang) {
  const minutes = Math.round(seconds / 60)
  if (minutes < 1) return '< 1 min'
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) {
    const rest = minutes % 60
    if (!rest) return `${hours} h`
    return lang === 'fr' ? `${hours} h ${String(rest).padStart(2, '0')}` : `${hours} h ${rest} min`
  }
  const days = Math.floor(hours / 24)
  const rest = hours % 24
  const day = lang === 'fr' ? 'j' : 'd'
  return rest ? `${days} ${day} ${rest} h` : `${days} ${day}`
}

// The attacks of CIC-IDS-2017, as the model names them, in words a reader outside the team understands
const ATTACKS: Record<string, Record<Lang, string>> = {
  Infiltration: { fr: 'Infiltration', en: 'Infiltration' },
  PortScan: { fr: 'Balayage de ports', en: 'Port scan' },
  Bot: { fr: 'Botnet', en: 'Botnet' },
  DDoS: { fr: 'Déni de service distribué', en: 'Distributed denial of service' },
  'DoS Hulk': { fr: 'Déni de service (Hulk)', en: 'Denial of service (Hulk)' },
  'DoS GoldenEye': { fr: 'Déni de service (GoldenEye)', en: 'Denial of service (GoldenEye)' },
  'DoS slowloris': { fr: 'Déni de service (Slowloris)', en: 'Denial of service (Slowloris)' },
  'DoS Slowhttptest': { fr: 'Déni de service (SlowHTTPTest)', en: 'Denial of service (SlowHTTPTest)' },
  Heartbleed: { fr: 'Heartbleed', en: 'Heartbleed' },
  'FTP-Patator': { fr: 'Force brute FTP', en: 'FTP brute force' },
  'SSH-Patator': { fr: 'Force brute SSH', en: 'SSH brute force' },
  'Web Attack - Brute Force': { fr: 'Attaque web : force brute', en: 'Web attack: brute force' },
  'Web Attack - XSS': { fr: 'Attaque web : XSS', en: 'Web attack: XSS' },
  'Web Attack - Sql Injection': { fr: 'Attaque web : injection SQL', en: 'Web attack: SQL injection' },
}

// The name of an attack in the language of the interface; one this file does not know is shown as it is
export function attackName(label: string, lang: Lang) {
  return ATTACKS[label]?.[lang] ?? label
}

// The days of the capture, as train_alert_triage.py names them (Monday-WorkingHours), in their order
export const WEEKDAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const
export type Weekday = (typeof WEEKDAYS)[number]

export function weekdayOf(day: string): Weekday | null {
  const name = day.split('-')[0].toLowerCase()
  return (WEEKDAYS as readonly string[]).includes(name) ? (name as Weekday) : null
}
