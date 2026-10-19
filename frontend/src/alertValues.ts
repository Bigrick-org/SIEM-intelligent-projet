// Order and icons of the values the API returns. Their names, in each language, are in i18n.ts.

import {
  IconArrowBackUp,
  IconCircleCheck,
  IconCircleDot,
  IconEye,
  IconEyeCheck,
  IconMessage2,
  IconShieldCheck,
  type TablerIcon,
} from '@tabler/icons-react'
import type { AlertAction, AlertSort, Gate, IncidentKind, Severity, Status, TriageOutcome, Verdict } from './api.ts'

// From the most severe to the least severe
export const SEVERITIES: Severity[] = ['critical', 'high', 'medium', 'low']

export const STATUSES: Status[] = ['new', 'acknowledged', 'closed']

// The orders of the list of the alerts, the default first; what the triage decided, in its order; the lowest
// confidences of the model the list can be cut at
export const ALERT_SORTS: AlertSort[] = ['recent', 'oldest', 'severity', 'confidence']
export const TRIAGE_OUTCOMES: TriageOutcome[] = ['rules', 'model', 'escalated']
export const MIN_CONFIDENCES = [0.5, 0.75, 0.9]

export const STATUS_ICONS: Record<Status, TablerIcon> = {
  new: IconCircleDot,
  acknowledged: IconEye,
  closed: IconCircleCheck,
}

export const ACTION_ICONS: Record<AlertAction, TablerIcon> = {
  acknowledge: IconEyeCheck,
  close: IconCircleCheck,
  reopen: IconArrowBackUp,
  comment: IconMessage2,
  review: IconShieldCheck,
}

// From the most serious to the least
export const VERDICTS: Verdict[] = ['true_positive', 'benign_positive', 'false_positive']

// The verdicts that confirm the closing of an alert the triage closed: one that was an attack is reopened instead
export const REVIEW_VERDICTS: Verdict[] = ['false_positive', 'benign_positive']

// The colours of the charts, one per meaning, the same on every page (index.css, --chart-*):
// the noise the rules closed, the false alarms the model closed, what reached the analysts, what they handled,
// the attacks they confirmed, what the triage escalated without recognizing an attack, and the outside addresses
export const TONES = {
  rules: 'var(--chart-rules)',
  model: 'var(--chart-model)',
  escalated: 'var(--chart-escalated)',
  handled: 'var(--chart-handled)',
  confirmed: 'var(--chart-confirmed)',
  lookAnyway: 'var(--chart-look)',
  outside: 'var(--chart-outside)',
}

export const VERDICT_TONES: Record<Verdict, string> = {
  true_positive: TONES.confirmed,
  benign_positive: TONES.escalated,
  false_positive: TONES.rules,
}

// The kinds of incident, the attacks the model recognized first. Their tones are those of the dashboard's chart of
// what the triage recognized: an attack, or a reason to look anyway.
export const INCIDENT_KINDS: IncidentKind[] = ['attack', 'burst', 'new_signature', 'other']

export const KIND_TONES: Record<IncidentKind, string> = {
  attack: TONES.escalated,
  burst: TONES.lookAnyway,
  new_signature: TONES.lookAnyway,
  other: TONES.lookAnyway,
}

// The threat level of the dashboard, from the lowest, in the colours of the severities
export type ThreatLevel = 'low' | 'medium' | 'high' | 'critical'

export const THREAT_LEVELS: ThreatLevel[] = ['low', 'medium', 'high', 'critical']

export const LEVEL_TONES: Record<ThreatLevel, string> = {
  low: 'var(--severity-low)',
  medium: 'var(--severity-medium)',
  high: 'var(--severity-high)',
  critical: 'var(--severity-critical)',
}

// How the text of a report passed its checks: kept as the model wrote it, written by the code without a model,
// written by the code after the model's text was refused
export const GATE_TONES: Record<Gate, string> = {
  pass: 'var(--severity-low)',
  warn: 'var(--severity-medium)',
  fail: 'var(--severity-critical)',
}
