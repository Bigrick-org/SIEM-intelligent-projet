// Types and calls for the API described in Doc/api.md

export type Severity = 'low' | 'medium' | 'high' | 'critical'
export type Status = 'new' | 'acknowledged' | 'closed'

export interface Alert {
  id: number
  detected_at: string
  attack_type: string
  severity: Severity
  confidence: number
  destination_port: number
  status: Status
}

export interface AlertPage {
  total: number
  items: Alert[]
}

export interface Count {
  name: string
  count: number
}

export interface Stats {
  total: number
  by_attack_type: Count[]
  by_severity: Count[]
  by_status: Count[]
}

// A filter that is not set keeps every alert
export interface AlertFilters {
  attack_type?: string
  severity?: Severity
  status?: Status
}

export function countOf(counts: Count[], name: string) {
  return counts.find((count) => count.name === name)?.count ?? 0
}

async function get<T>(path: string): Promise<T> {
  const response = await fetch(path)
  if (!response.ok) {
    throw new Error(`${response.status} ${response.statusText}`)
  }
  return response.json()
}

export function fetchAlerts(query: AlertFilters & { limit: number; offset: number }): Promise<AlertPage> {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) params.set(key, String(value))
  }
  return get(`/api/alerts?${params}`)
}

export function fetchStats(): Promise<Stats> {
  return get('/api/stats')
}
