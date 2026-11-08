// Types and calls for the API described in Doc/api.md

export type Severity = 'low' | 'medium' | 'high' | 'critical'
export type Status = 'new' | 'acknowledged' | 'closed'
// The conclusion of the analyst who closed an alert: a real attack, real but expected activity, or a rule that
// fired without the activity it describes
export type Verdict = 'true_positive' | 'benign_positive' | 'false_positive'
// review: an analyst confirms that an alert the triage closed, drawn for a check, was indeed no attack
export type AlertAction = 'acknowledge' | 'close' | 'reopen' | 'comment' | 'review'
export type IncidentAction = Exclude<AlertAction, 'review'>
// Why the escalated alerts of an incident were grouped: an attack the model recognized, a burst of one source,
// a signature new to the model, anything else
export type IncidentKind = 'attack' | 'burst' | 'new_signature' | 'other'

export interface Alert {
  id: number
  // When the SIEM raised the alert, and when the sensor saw the packet (in the time of the capture)
  detected_at: string
  event_time: string
  // The rule of the sensor that raised the alert, and a short title for it in each language
  signature_id: number | null
  signature: string
  summary_en: string
  summary_fr: string
  category: string
  severity: Severity
  src_ip: string | null
  src_port: number | null
  dest_ip: string | null
  destination_port: number
  protocol: string
  // What the triage decided, and why
  triage_tier: 'rules' | 'model'
  triage_reason: string
  // Probability that the alert is real, given by the model; null when a rule closed it
  confidence: number | null
  predicted_attack: string | null
  // What the triage decided, whatever the analysts did since
  triage_action: 'escalate' | 'close' | null
  status: Status
  // The analyst who took the alert, their verdict when they closed it, and when
  assignee: string | null
  verdict: Verdict | null
  acknowledged_at: string | null
  resolved_at: string | null
  // The incident of an escalated alert, once it is put in one
  incident_id: number | null
  // A closed alert drawn for an analyst to check: 1 while it waits, 2 once checked
  review: number | null
}

// One action of an analyst on an alert
export interface AlertEvent {
  at: string
  analyst: string
  action: AlertAction
  verdict: Verdict | null
  comment: string | null
  // How many alerts the action was applied to: more than 1 when the alerts like this one were included
  batch_size: number
  // The incident, when the action was taken on all its alerts at once
  incident_id?: number | null
}

// The alert as the SIEM stored it: its rule, and the record of the sensor with the traffic it saw
export interface SiemAlert {
  rule?: { id?: string; level?: number; description?: string; groups?: string[] }
  data?: Record<string, unknown>
  [field: string]: unknown
}

export interface AlertDetail extends Alert {
  siem: SiemAlert | null
  // The numbers the classifier read, and the inputs of the checkpoint
  features: Record<string, number> | null
  // What the analysts did with it, oldest first
  history: AlertEvent[]
  // The other open alerts with the same signature from the same source
  similar_open: number
  // Its incident, if it is in one
  incident: IncidentSummary | null
}

export interface ActionRequest {
  action: AlertAction
  verdict?: Verdict
  comment?: string
  analyst: string
  // Also apply it to the open alerts like this one
  similar?: boolean
}

export interface ActionResult {
  applied: number
  alert: AlertDetail
}

// ---- Incidents: the escalated alerts that tell one story, grouped by the harness

// The source, the destination and the signature of most alerts of an incident
export interface MainChain {
  src: string | null
  dest: string | null
  signature_id: number | null
  title_en: string | null
  title_fr: string | null
}

export interface IncidentSummary {
  id: number
  kind: IncidentKind
  // new while one of its alerts is new, acknowledged while one is being handled, closed when all are
  status: Status
  severity: Severity | null
  // The attack the model recognized in most of its alerts, if any
  attack: string | null
  alerts: number
  new_alerts: number
  acknowledged_alerts: number
  // The time of the traffic of its first and last alerts, and when the SIEM raised them
  first_event: string | null
  last_event: string | null
  first_detected: string | null
  last_detected: string | null
  host_count: number
  signature_count: number
  main_chain: MainChain | null
  // Written by the medium model from the facts of the incident (named_by), or null: the interface composes one
  title_en: string | null
  title_fr: string | null
  summary_en: string | null
  summary_fr: string | null
  named_by: string | null
}

// What the tier 3 model thinks the facts of an incident look like (backend/second_opinion.py): advisory, with how
// often that model was right on the labelled incidents of the replay
export interface SecondOpinion {
  verdict: 'attack' | 'ordinary' | 'unsure'
  reasons_en: string[]
  reasons_fr: string[]
  model: string
  accuracy: number
  cases: number
  measured_at: string
}

// Alerts of one signature between two hosts
export interface Chain {
  src: string | null
  dest: string | null
  signature_id: number | null
  signature: string
  title_en: string
  title_fr: string
  alerts: number
  first: string
  last: string
  port: number | null
}

export interface IncidentEvent {
  at: string
  analyst: string
  action: IncidentAction
  verdict: Verdict | null
  comment: string | null
  batch_size: number
}

export interface IncidentDetail extends IncidentSummary {
  chains: Chain[]
  chain_count: number
  internal_hosts: Count[]
  external_hosts: Count[]
  signatures: { signature_id: number | null; signature: string; title_en: string; title_fr: string; count: number }[]
  // The attacks the model recognized in its alerts
  recognized: Count[]
  // How many of its alerts fell in each slice of its time, from start, each slice lasting slice_seconds
  timeline: { start: string | null; slice_seconds: number; counts: number[] }
  // The incidents found later to be the same attack, merged into this one
  merged: number[]
  // What the analysts did with the incident as a whole, oldest first
  history: IncidentEvent[]
  // Null until the tier 3 model has given one, and only while that model is measured well enough
  second_opinion: SecondOpinion | null
}

export interface IncidentPage {
  total: number
  // How many incidents of each kind are in each state, whatever the filters
  counts: Partial<Record<IncidentKind, Partial<Record<Status, number>>>>
  items: IncidentSummary[]
}

// open: new or acknowledged
export interface IncidentFilters {
  kind?: IncidentKind
  status?: Status | 'open'
  sort?: 'recent' | 'severity' | 'alerts'
}

export interface IncidentActionRequest {
  action: IncidentAction
  verdict?: Verdict
  comment?: string
  analyst: string
}

export interface IncidentActionResult {
  applied: number
  incident: IncidentDetail
}

// ---- The language models: the record of their calls and their evaluations

export interface TierHealth {
  model: string | null
  context_tokens: number | null
  // Unix time until which the tier is paused after too many failed calls in a row, or null
  paused_until: number | null
  // Over the last hours of the record: its calls, those that succeeded, by outcome and by purpose
  calls: number
  ok: number
  outcomes: Record<string, number>
  by_purpose: Record<string, number>
  mean_latency_ms: number | null
  last_failure: { at: string; outcome: string; detail: string | null; purpose: string } | null
}

export interface LlmHealth {
  hours: number
  tiers: Record<'2' | '3', TierHealth>
}

export type EvaluationSuite = 'titles' | 'incidents' | 'assistant' | 'second_opinion' | 'verdicts'

export interface LlmEvaluation {
  id: number
  at: string
  tier: number
  suite: EvaluationSuite
  model: string | null
  prompt_version: string | null
  cases: number
  // From 0 to 1
  score: number
  results: {
    pass_rate?: number
    mean_similarity?: number | null
    refusals?: Record<string, number>
    by_check?: Record<string, [number, number]>
    // The second opinion: the attacks the model called ordinary activity, and the labelled incidents of each kind
    attacks_called_ordinary?: number
    labelled_incidents?: Record<string, number>
  }
}

// ---- Long jobs: the retraining of the classifier, a report, the evaluation of the models

// Also the steps of the setup guide: the labelling of the alerts, the training of the classifier, a download on Ollama
export type JobKind = 'retrain' | 'report' | 'evaluate' | 'label' | 'train' | 'pull' | 'verdicts'

export interface Job {
  id: number
  kind: JobKind
  status: 'queued' | 'running' | 'done' | 'failed'
  created_at: string
  started_at: string | null
  finished_at: string | null
  // Where it is, and how far from 0 to 1
  stage: string | null
  progress: number
  params: Record<string, unknown> | null
  result: Record<string, unknown> | null
  error: string | null
  // Its messages after the one asked for, oldest first
  events: { id: number; at: string; message: string }[]
}

export interface Retraining {
  id: number
  job_id: number | null
  created_at: string
  verdicts: number
  promoted: number
  // "passed every check", or why the candidate was not kept
  reason: string | null
  kept_as: string | null
  metrics: {
    held_out?: number
    candidate_agreement?: number
    current_agreement?: number
    real_verdicts?: number
  }
}

// ---- Reports for management

// pass: the summary of the model passed every check; warn: no model, the summary is the code's;
// fail: the text of the model was refused twice, the summary is the code's
export type Gate = 'pass' | 'warn' | 'fail'

export interface ReportListing {
  id: number
  created_at: string
  lang: 'fr' | 'en'
  gate: Gate
  // The model that wrote the summary, or "code"
  model: string | null
}

export interface ReportIncident {
  id: number
  kind: IncidentKind
  status: Status
  severity: Severity | null
  attack: string | null
  alerts: number
  new_alerts: number
  acknowledged_alerts: number
  first_event: string | null
  last_event: string | null
  title_en: string | null
  title_fr: string | null
  summary_en: string | null
  summary_fr: string | null
  main_chain: { src: string | null; dest: string | null; signature: string; alerts: number } | null
}

export interface Report extends ReportListing {
  checks: { attempt: number; ok: boolean; outcome?: string; reason?: string }[]
  generated_at: string
  period: { first_packet: string | null; last_alert: string | null }
  figures: {
    received: number
    closed_by_the_rules: number
    closed_by_the_classifier: number
    closed_automatically: number
    closed_automatically_percent: number
    escalated_to_the_team: number
    escalated_percent: number
    incidents: number
    incidents_by_kind: Partial<Record<IncidentKind, number>>
    open_incidents: number
    confirmed_attacks: number
    false_alarms_found_by_the_team: number
    legitimate_activity_found_by_the_team: number
    actions_of_the_team: number
    mean_seconds_to_acknowledge: number | null
    mean_seconds_to_close: number | null
    closed_alerts_waiting_for_a_check: number
  }
  incidents: ReportIncident[]
  days: { day: string; received: number; escalated: number }[]
  models: Record<string, { model: string | null; calls: number; ok: number; mean_latency_ms: number | null }>
  summary: { text: string; highlights: string[]; written_by: string }
}

// The figures of a report that are shown each on its own line
export type ReportFigure = Exclude<keyof Report['figures'], 'closed_automatically_percent' | 'escalated_percent' | 'incidents_by_kind'>

// ---- The other pages

// The figures of the dashboard (GET /api/dashboard)
export interface Dashboard {
  total: number
  first_event: string | null
  last_alert: string | null
  // Alerts the SIEM raised in the last hour
  last_hour: number
  // What the triage decided: closed by the rules, closed by the model, escalated to the analysts
  outcomes: { rules: number; model: number; escalated: number }
  status: Record<Status, number>
  open_by_severity: Count[]
  escalated_by_severity: Count[]
  // What the triage recognized in the alerts it escalated: an attack, or "~burst", "~new_signature", "~other"
  recognized: Count[]
  internal_hosts: Count[]
  external_hosts: Count[]
  // One entry per hour of the traffic, in UTC ("2017-07-06T14"). Of the escalated alerts, attack counts those in which
  // the model recognized an attack; the others were escalated for a burst, a new signature.
  timeline: { hour: string; rules: number; model: number; escalated: number; attack: number }[]
  // The incidents of each kind and how many are open, the open ones by severity (the attacks apart), the attacks
  // the classifier recognized in them, and the open attacks to look at first
  incidents: {
    by_kind: Partial<Record<IncidentKind, { total: number; open: number }>>
    open_by_severity: Partial<Record<Severity, number>>
    open_attacks_by_severity: Partial<Record<Severity, number>>
    by_attack: { name: string; incidents: number; open: number; alerts: number }[]
    top: IncidentSummary[]
  }
  // The closed alerts drawn for a check: waiting, checked
  review: { waiting?: number; checked?: number }
  analysts: {
    handled: number
    resolved: number
    verdicts: Count[]
    // Mean seconds from the alert to the first analyst who took it, and to the analyst who closed it
    time_to_acknowledge: number | null
    time_to_resolve: number | null
    oldest_waiting: string | null
  }
  system: { siem: string; classifier: boolean; models: AssistantStatus; llm: LlmHealth }
}

// A detection rule of the sensor (a signature) that raised alerts: what the triage did with its alerts, what the
// analysts concluded, and how many of its alerts the classifier was trained on
export interface SignatureFigures {
  signature_id: number | null
  signature: string
  title_en: string
  title_fr: string
  category: string | null
  severity: Severity
  alerts: number
  rules: number
  model: number
  escalated: number
  verdicts: Record<Verdict, number>
  last_detected: string | null
  in_training: number
}

export type AdviceKind =
  | 'siem_down' | 'critical_attacks' | 'no_model' | 'model_paused' | 'model_failing' | 'review_waiting'
  | 'retrain_ready' | 'noisy_signature' | 'bursts' | 'new_signatures' | 'evaluate_models' | 'titles_given_up'

// A piece of advice of the detection page: a fact the API counted, and the figures it names
export interface Advice {
  kind: AdviceKind
  tone: 'critical' | 'warning' | 'info'
  count?: number
  detail?: string | null
  tier?: number
  model?: string | null
  share?: number
  alerts?: number
  incidents?: number
  signature?: string
  title_en?: string
  title_fr?: string
  escalated?: number
  dismissed?: number
  models?: string[]
}

// The detection page (GET /api/triage)
export interface TriageReport {
  // The alerts each noise rule closed: its family of signatures ("not_ip" for frames that are not IP), and its reason
  rules: (Count & { reason: string })[]
  // Why the checkpoint escalated: "model", "new_signature", "burst"
  escalations: Count[]
  model_closed: number
  settings: { escalation_threshold: number; new_signature_below: number; burst_alerts: number }
  // The detection rules that raised alerts, the most alerts first
  signatures: SignatureFigures[]
  classifier: {
    loaded: boolean
    // What the classifier is: its algorithm (HistGradientBoostingClassifier), its classes, its inputs, when it was trained
    card: { algorithm: string; library: string; classes: string[]; features: number; iterations: number | null; trained_at: string } | null
    trained_on: number | null
    signatures_in_training: number
    scores: { label: string; precision: number; recall: number; support: number }[]
    evaluation: {
      random_test: { alerts: number; real_escalated: number; false_alarms_closed: number }
      unseen_days: {
        day: string
        alerts: number
        real: number
        real_escalated: number | null
        false_alarms_closed: number
        attacks: string[]
      }[]
    } | null
  }
  // The titles of the signatures: by hand, by the model, and those it failed on too often
  titles: { by_hand: number; by_model: number; given_up: number }
  incidents: {
    named_by_model: number
    total: number
    // How well the incidents follow the attacks of CIC-IDS-2017 (ml/evaluation/evaluate_incidents.py)
    evaluation: {
      // Passes of the replayed week, and the escalated alerts in them
      passes: number
      alerts: number
      incidents_per_pass: number
      by_kind_per_pass: Partial<Record<IncidentKind, number>>
      mostly_real_per_pass: number
      // The share of alerts that carry the label most common in their incident
      purity: number | null
      mixing_attacks_per_pass: number
      // For each attack: in how many incidents it is split, and the share of its alerts in the largest
      attacks: Record<string, { incidents_per_pass: number; share_in_largest: number }>
    } | null
  }
  // The analysts' verdicts on what the triage escalated, how many alerts it closed they reopened, the sample of
  // closed alerts to check, and the verdicts a retraining can use
  feedback: {
    verdicts: Count[]
    reopened: number
    review: { waiting?: number; checked?: number }
    usable_verdicts: number
    minimum_verdicts: number
  }
  retrainings: Retraining[]
  models: AssistantStatus
  llm: LlmHealth
  llm_evaluations: LlmEvaluation[]
  // Whether the second opinions of tier 3 are written and shown (backend/second_opinion.py): the model, how it
  // measured on the labelled incidents, the share it must reach, and how many opinions exist
  second_opinion: {
    model: string | null
    minimum_accuracy: number
    measure: { score: number; cases: number; at: string } | null
    on: boolean
    written: number
  }
  // Whether the tier 3 model gives verdicts on the alerts as an analyst would (backend/ai_analyst.py)
  ai_analyst: {
    model: string | null
    minimum_accuracy: number
    measure: { score: number; cases: number; at: string } | null
    on: boolean
    written: number
  }
  // What the team could do next, the most urgent first
  recommendations: Advice[]
}

// One entry of the journal: an action of an analyst, on one alert, on it and the ones like it, or on an incident
export interface ActivityEntry {
  at: string
  analyst: string
  action: AlertAction
  verdict: Verdict | null
  comment: string | null
  alert_id: number
  alerts: number
  signature: string
  summary_en: string
  summary_fr: string
  severity: Severity
  incident: IncidentSummary | null
}

export interface ActivityPage {
  total: number
  items: ActivityEntry[]
}

export interface AssistantStatus {
  available: boolean
  provider: string | null
  tier2_model: string | null
  tier3_model: string | null
  // local (LM Studio or Ollama) or anthropic (the Claude API), per tier
  tier2_provider?: TierProvider
  tier3_provider?: TierProvider
  error: string | null
}

// ---- The Settings page: the key of the Claude API (never given back) and the provider and model of each tier

export type LocalProvider = 'lmstudio' | 'ollama'
export type TierProvider = LocalProvider | 'anthropic'

export interface TierChoice {
  provider: TierProvider
  // Empty: the first model the provider offers
  model: string | null
}

export interface LocalServerView {
  provider: LocalProvider
  url: string
  available: boolean
  models: string[]
  error: string | null
}

export interface SettingsView {
  servers: Record<LocalProvider, LocalServerView>
  anthropic: {
    configured: boolean
    // The Claude API accepted the key
    active: boolean
    models: string[]
    error: string | null
    source: 'page' | 'environment' | null
  }
  tiers: Record<'2' | '3', TierChoice & { in_use: string | null }>
  // Offered when the API has not given its list
  known_anthropic_models: string[]
}

export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
}

// What the analyst is looking at when they ask (assistant.ts): a page, the item open on it, the filters of its list
export type ScopePage = 'dashboard' | 'incidents' | 'incident' | 'alerts' | 'alert' | 'detection' | 'reports' | 'report' | 'journal' | 'settings'

export interface ChatScope {
  page: ScopePage
  id?: number
  filters?: Record<string, string | number | boolean>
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
  by_signature: Count[]
  by_severity: Count[]
  by_status: Count[]
}

// The orders of the list of the alerts, and what the triage decided (closed by the rules or the model, escalated)
export type AlertSort = 'recent' | 'oldest' | 'severity' | 'confidence'
export type TriageOutcome = 'rules' | 'model' | 'escalated'

// A filter that is not set keeps every alert
export interface AlertFilters {
  signature?: string
  severity?: Severity
  status?: Status
  // The alerts of an incident
  incident?: number
  // The closed alerts drawn for a check
  review?: 'waiting' | 'checked'
  // The order of the list (the newest first when not set) and the finer filters (MoreFilters.tsx)
  sort?: AlertSort
  triage?: TriageOutcome
  // The attack the model finds most likely
  attack?: string
  // At either end of the alert
  address?: string
  port?: number
  // ISO moments, detected_at between them
  since?: string
  until?: string
  min_confidence?: number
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

// A refused action comes back with its reason in "detail"
async function post<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) {
    const detail = await response.json().then((error) => error.detail, () => null)
    throw new Error(typeof detail === 'string' ? detail : `${response.status} ${response.statusText}`)
  }
  return response.json()
}

// PUT and DELETE, for the settings: a refused change comes back with its reason in "detail"
async function send<T>(method: 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const response = await fetch(path, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!response.ok) {
    const detail = await response.json().then((error) => error.detail, () => null)
    throw new Error(typeof detail === 'string' ? detail : `${response.status} ${response.statusText}`)
  }
  return response.json()
}

// The query of a list: the values that are set
function query(values: object) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined) params.set(key, String(value))
  }
  return params
}

export function fetchAlerts(filters: AlertFilters & { limit: number; offset: number }): Promise<AlertPage> {
  return get(`/api/alerts?${query(filters)}`)
}

export function fetchStats(): Promise<Stats> {
  return get('/api/stats')
}

export function fetchAlert(id: number): Promise<AlertDetail> {
  return get(`/api/alerts/${id}`)
}

export function fetchAssistant(): Promise<AssistantStatus> {
  return get('/api/assistant')
}

export function postAction(id: number, request: ActionRequest): Promise<ActionResult> {
  return post(`/api/alerts/${id}/actions`, request)
}

export function fetchIncidents(filters: IncidentFilters & { limit: number; offset: number }): Promise<IncidentPage> {
  return get(`/api/incidents?${query(filters)}`)
}

export function fetchIncident(id: number): Promise<IncidentDetail> {
  return get(`/api/incidents/${id}`)
}

export function postIncidentAction(id: number, request: IncidentActionRequest): Promise<IncidentActionResult> {
  return post(`/api/incidents/${id}/actions`, request)
}

export function fetchDashboard(): Promise<Dashboard> {
  return get('/api/dashboard')
}

export function fetchTriage(): Promise<TriageReport> {
  return get('/api/triage')
}

export function fetchActivity(limit: number, offset: number): Promise<ActivityPage> {
  return get(`/api/activity?limit=${limit}&offset=${offset}`)
}

// Start a job, or get the one of this kind already running
// model: what a pull downloads on Ollama
export function startJob(kind: JobKind, lang: 'fr' | 'en', model?: string): Promise<Job> {
  return post('/api/jobs', { kind, lang, model })
}

export function fetchJobs(kind: JobKind, limit = 1): Promise<Job[]> {
  return get(`/api/jobs?kind=${kind}&limit=${limit}`)
}

// A job, with its messages after the one numbered after
export function fetchJob(id: number, after = 0): Promise<Job> {
  return get(`/api/jobs/${id}?after=${after}`)
}

export function fetchReports(): Promise<ReportListing[]> {
  return get('/api/reports')
}

export function fetchReport(id: number): Promise<Report> {
  return get(`/api/reports/${id}`)
}

// refresh: the servers are asked again for their models now (one just downloaded or loaded)
export function fetchSettings(refresh = false): Promise<SettingsView> {
  return get(refresh ? '/api/settings?refresh=true' : '/api/settings')
}

// The setup guide (backend/setup.py): each piece the dashboard needs, and what is in place
export interface SetupStatus {
  dataset: { flows_csv: number; pcaps: number; folder: string }
  sensor: { days: string[]; expected: number }
  siem: { configured: boolean; status: string }
  alerts: { stored: number; last_detected: string | null; flowing: boolean }
  labels: { present: boolean; alerts: number | null }
  classifier: { present: boolean; trained_at: string | null; evaluated: boolean }
  language_models: {
    available: boolean
    error: string | null
    // Which local server answers, and what it offers
    servers: Record<LocalProvider, { answers: boolean; models: string[] }>
    suggested_ollama_model: string
    tier2_model: string | null
    tier3_model: string | null
    anthropic_active: boolean
  }
  evaluations: {
    current_models: string[]
    missing: string[]
    latest: Record<string, { model: string | null; score: number | null; cases: number; at: string }>
  }
}

export function fetchSetup(): Promise<SetupStatus> {
  return get('/api/settings/setup')
}

export function putAnthropicKey(apiKey: string): Promise<SettingsView> {
  return send('PUT', '/api/settings/anthropic-key', { api_key: apiKey })
}

export function deleteAnthropicKey(): Promise<SettingsView> {
  return send('DELETE', '/api/settings/anthropic-key')
}

export function putTiers(tiers: Record<'2' | '3', TierChoice>): Promise<SettingsView> {
  return send('PUT', '/api/settings/tiers', { tiers })
}

// Ask the assistant about what the analyst is looking at. The answer arrives in pieces, passed to onText as they
// come. The API sends one JSON object per line: {"type": "text", "text"}, then {"type": "done"} or {"type": "error"}.
// It resolves to true when the length limit cut the answer.
export async function streamChat(
  scope: ChatScope,
  messages: ChatMessage[],
  lang: 'fr' | 'en',
  onText: (text: string) => void,
  signal: AbortSignal,
): Promise<boolean> {
  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scope, messages, lang }),
    signal,
  })
  if (!response.ok || !response.body) {
    throw new Error(`${response.status} ${response.statusText}`)
  }
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let pending = ''
  let truncated = false
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    pending += decoder.decode(value, { stream: true })
    const lines = pending.split('\n')
    pending = lines.pop() ?? ''
    for (const line of lines.filter(Boolean)) {
      const event = JSON.parse(line) as { type: string; text?: string; message?: string; truncated?: boolean }
      if (event.type === 'text' && event.text) onText(event.text)
      else if (event.type === 'done') truncated = Boolean(event.truncated)
      else if (event.type === 'error') throw new Error(event.message ?? 'error')
    }
  }
  return truncated
}
