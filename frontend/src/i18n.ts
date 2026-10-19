// Every text of the interface, in French and in English, and the language being used.
// A component gets the texts with:  const { t } = useI18n()

import { useSyncExternalStore } from 'react'
import type { Advice, AdviceKind, AlertAction, AlertSort, EvaluationSuite, Gate, IncidentAction, IncidentKind, Job, ReportFigure, Severity, Status, TriageOutcome, Verdict } from './api.ts'
import type { TacticId } from './attackTactics.ts'
import type { ThreatLevel } from './alertValues.ts'
import { formatNumber, type Weekday } from './format.ts'
import type { PageId } from './pages/index.ts'

export type Lang = 'fr' | 'en'

// Each language is written under its own name, whatever the language of the interface
export const LANGUAGES: { value: Lang; label: string }[] = [
  { value: 'fr', label: 'Français' },
  { value: 'en', label: 'English' },
]

// Numbers are given to these texts already written (format.ts), as text. A text that agrees with its number
// (1 alerte, 2 alertes) takes the number itself and writes it.
type Count = string

const frNumber = (value: number) => formatNumber(value, 'fr')
const enNumber = (value: number) => formatNumber(value, 'en')

export interface Messages {
  appName: string
  menu: string
  hideMenu: string
  showMenu: string
  pagesLabel: string
  pages: Record<PageId, string>
  settings: string
  settingsPage: {
    claudeApi: string
    keyState: string
    keySource: string
    sources: Record<'page' | 'environment', string>
    keyNone: string
    keyActive: (models: number) => string
    keyRefused: (error: string) => string
    keyLabel: string
    keyPlaceholder: string
    keyReplacePlaceholder: string
    keySave: string
    keyRemove: string
    keyNote: string
    tiers: string
    provider: string
    providers: Record<'lmstudio' | 'ollama' | 'anthropic', string>
    providerClaudeHint: string
    firstOffered: string
    inUse: (model: string) => string
    save: string
    loading: string
    localState: (available: boolean) => string
    refresh: string
    modelLabel: string
    modelHint: string
    howTo: string
    openWeights: string
    closedSource: string
    lmstudioSteps: string[]
    ollamaSteps: string[]
    noLocalSteps: string[]
    claudeSteps: string[]
    models: string
    other: string
    otherHint: string
    setup: {
      title: string
      intro: string
      copy: string
      copied: string
      states: Record<'done' | 'todo' | 'running' | 'problem', string>
      dataset: { title: string; detail: (csv: number, pcaps: number, folder: string) => string; todo: string; link: string }
      sensor: { title: string; detail: (done: number, expected: number) => string; todo: string }
      siem: { title: string; detail: (status: string) => string; todo: string }
      alerts: { title: string; detail: (stored: string, last: string) => string; none: string; stalled: string }
      labels: { title: string; detail: (count: string) => string; todo: string; run: string }
      classifier: { title: string; detail: (at: string) => string; todo: string; run: string }
      languageModels: {
        title: string
        ok: (tier2: string, tier3: string) => string
        todo: (error: string) => string
        pull: string
        pullHint: string
        ollamaDown: string
        claude: string
      }
      evaluations: { title: string; ok: string; missing: (models: string) => string; run: string }
    }
  }
  theme: string
  themeLight: string
  themeDark: string
  language: string
  // The name that signs the actions on the alerts (analyst.ts)
  analystName: string
  analystPlaceholder: string
  // Who did an action signed without a name
  someAnalyst: string
  loading: string
  views: string
  tiles: Record<'critical' | 'new' | 'acknowledged' | 'closed', { label: string; hint: string }>
  alerts: string
  filters: string
  // What separates the name of a filter from its value: "Sévérité : Toutes", "Severity: All"
  filterSeparator: string
  filterSeverity: string
  filterStatus: string
  filterSignature: string
  // "All" agrees with the noun in French, so each filter has its own
  allSeverities: string
  allStatuses: string
  allSignatures: string
  reset: string
  // The filters the links of other pages set on the list of the alerts, and the cross that removes one
  filterIncident: string
  filterReview: string
  removeFilter: string
  // A closed alert drawn for a check: waiting for it, checked
  reviewStates: Record<'waiting' | 'checked', string>
  // The button "Filtres" of the bar of the alerts: the order of the list and the finer filters, in its panel
  moreFilters: {
    button: string
    title: string
    sort: string
    sorts: Record<AlertSort, string>
    triage: string
    allTriage: string
    triageOutcomes: Record<TriageOutcome, string>
    attack: string
    allAttacks: string
    address: string
    addressPlaceholder: string
    addressInvalid: string
    port: string
    portPlaceholder: string
    portInvalid: string
    period: string
    since: string
    until: string
    confidence: string
    anyConfidence: string
    clear: string
    apply: string
  }
  columns: Record<'detectedAt' | 'signature' | 'severity' | 'confidence' | 'port' | 'status', string>
  severity: Record<Severity, string>
  status: Record<Status, string>
  apiDown: (error: string) => string
  loadingAlerts: string
  noAlerts: string
  pageSummary: (total: number, page: number, pageCount: number) => string
  previous: string
  next: string
  percent: (value: number) => string
  // The page of one alert
  backToAlerts: string
  loadingAlert: string
  alertMissing: string
  sections: Record<'triage' | 'history' | 'connection' | 'rule' | 'context' | 'raw', string>
  // The heading of the fields of one application protocol: "Application : HTTP"
  appLayer: (protocol: string) => string
  fields: Record<DetailField, string>
  decision: Record<'escalated' | 'closed', string>
  tier: Record<'rules' | 'model', string>
  verdicts: Record<Verdict, string>
  verdictHints: Record<Verdict, string>
  // What the triage escalated without recognizing an attack in it
  reasonKinds: Record<'burst' | 'new_signature' | 'other', string>
  // The buttons of the page of an alert, and the list that closes it
  actions: {
    label: string
    acknowledge: string
    acknowledgeHint: string
    close: string
    closeHint: string
    reopen: string
    reopenHint: string
    // Confirm that an alert the triage closed, drawn for a check, was no attack; or reopen it: the triage missed it
    review: string
    reviewHint: string
    confirmReview: string
    reopenMissedHint: string
    verdict: string
    note: string
    notePlaceholder: string
    similar: (count: Count) => string
    similarHint: string
    confirm: (count: Count | null) => string
    cancel: string
    working: string
    failed: (reason: string) => string
  }
  // The history of an alert, on its page
  history: {
    escalated: string
    closedByRules: string
    closedByModel: string
    acknowledge: (who: string) => string
    close: (who: string, verdict: string) => string
    reopen: (who: string) => string
    comment: (who: string) => string
    review: (who: string, verdict: string) => string
    others: (count: Count) => string
    // An action taken on every alert of an incident: its number, and how many alerts it changed
    onIncident: (incident: string, count: number) => string
    notePlaceholder: string
    add: string
  }
  // The assistant of the page of an alert, in its bubble
  assistant: {
    title: string
    open: string
    close: string
    model: (name: string) => string
    // What the analyst is looking at, as the hint and the panel name it
    about: {
      dashboard: string
      incidents: string
      incident: (id: number) => string
      alerts: string
      alert: (id: number) => string
      detection: string
      reports: string
      report: (id: number) => string
      journal: string
      settings: string
    }
    hint: (about: string) => string
    keys: string
    placeholder: string
    send: string
    stop: string
    writing: string
    unavailable: (reason: string) => string
    failed: (reason: string) => string
    truncated: string
  }
  dashboard: {
    // The row of key figures
    kpis: string
    threatLevel: string
    levels: Record<ThreatLevel, string>
    // The open attacks of the highest severities, under the threat level
    threatSub: (critical: number, high: number) => string
    openIncidents: string
    openIncidentsSub: (attacks: number) => string
    ackTime: string
    ackTarget: (target: string) => string
    ackNone: string
    received: string
    receivedSub: (lastHour: Count) => string
    automatic: string
    automaticSub: (days: number, hours: number) => string
    // How the work saved is estimated, in the tooltip of the share closed without an analyst
    automaticHint: (alerts: Count, minutes: number, hours: number) => string
    escalated: string
    escalatedSub: (incidents: number) => string
    // The cards: a title, and the line under it that says what is counted
    activity: string
    // What became of the alerts: the series of the chart of the activity, the bars of the card of the outcomes
    outcomes: Record<'rules' | 'model' | 'attack' | 'unusual', string>
    // The tooltip of one hour of the chart
    hourTitle: (moment: string, total: Count) => string
    firstIncidents: string
    viewAll: string
    noAttackOpen: string
    outcome: string
    receivedCaption: string
    unusualHint: string
    openOverview: string
    bySeverity: string
    byKind: string
    byTactic: (seen: number, all: number) => string
    noIncidentYet: string
    attacks: string
    attackColumns: Record<'attack' | 'tactic' | 'incidents' | 'alerts', string>
    // The tooltip of the incidents of an attack
    openOf: (open: number) => string
    escalatedTrend: string
    byDay: string
    // The tooltip of a day
    dayTitle: (day: string, share: string, received: Count) => string
    tacticNames: Record<TacticId, string>
    nothingRecognized: string
    response: string
    handled: string
    resolved: string
    timeToResolve: string
    oldestWaiting: string
    verdicts: string
    noAnalystYet: string
    hosts: string
    internal: string
    external: string
    nothingEscalated: string
    system: string
    siem: string
    siemStates: Record<'connected' | 'starting' | 'disabled' | 'unreachable', string>
    lastAlert: string
    ago: (duration: string) => string
    never: string
    classifier: string
    classifierLoaded: string
    classifierMissing: string
    modelTier: (tier: number) => string
    modelsUnavailable: string
    modelCalls: (hours: number) => string
    modelCallsValue: (calls: number, share: string) => string
    paused: (time: string) => string
    noCalls: string
    review: string
    reviewWaiting: (count: Count) => string
  }
  // The detection page: what to do next, the detection rules, and the engine that sorts their alerts
  detection: {
    recommendations: string
    allClear: string
    // Each piece of advice, from its kind and its figures (backend/recommendations.py)
    advice: Record<AdviceKind, { title: (item: Advice, lang: Lang) => string; detail: (item: Advice, lang: Lang) => string }>
    actions: Record<'seeAttacks' | 'check' | 'seeAlerts' | 'seeIncidents' | 'retrain' | 'seeHealth' | 'evaluate', string>
    rules: string
    rulesTable: {
      sort: string
      sorts: Record<'alerts' | 'escalated' | 'last', string>
      columns: Record<'rule' | 'severity' | 'alerts' | 'handling' | 'verdicts' | 'last', string>
      handling: Record<'rules' | 'model' | 'escalated', string>
      escalatedShare: (share: string) => string
      allRules: string
      allClosed: string
      rulesOnly: string
      newToModel: (count: number) => string
      inTraining: (count: number) => string
      summary: (total: number, page: number, pageCount: number) => string
    }
    noise: string
    notIp: string
    checkpoint: string
    threshold: string
    thresholdValue: (percent: number) => string
    newSignature: string
    newSignatureValue: (count: number) => string
    burst: string
    burstValue: (count: number) => string
    escalationKinds: Record<'model' | 'new_signature' | 'burst' | 'other', string>
    closedByModel: string
    classifier: string
    algorithm: string
    algorithmValue: (name: string, library: string) => string
    classes: string
    classesValue: (attacks: number) => string
    features: string
    featuresValue: (count: number) => string
    trainedOn: string
    trainedOnValue: (alerts: Count, signatures: number) => string
    trainedAt: string
    iterations: string
    noModel: string
    randomTest: string
    unseenDays: string
    realEscalated: string
    falseClosed: string
    day: string
    noAttack: string
    days: Record<Weekday, string>
    scores: string
    label: string
    precision: string
    recall: string
    support: string
    grouping: string
    incidentsTotal: string
    incidentsNamed: string
    perPass: string
    purity: string
    mixing: string
    attack: string
    incidentsPerPass: string
    inLargest: string
    groupingNotMeasured: string
    models: string
    healthHint: (hours: number) => string
    provider: string
    state: string
    available: string
    unavailable: (reason: string) => string
    titlesByHand: string
    titlesByModel: string
    titlesGivenUp: string
    tier: (number: number) => string
    tierRoles: Record<'2' | '3', string>
    tierColumn: string
    calls: string
    succeeded: string
    latency: string
    seconds: (value: string) => string
    outcomesTitle: string
    outcomes: Record<string, string>
    lastFailure: (tier: string, at: string, outcome: string) => string
    evaluations: string
    evaluate: string
    evaluateHint: string
    evaluateUnavailable: string
    suite: string
    score: string
    cases: string
    suites: Record<EvaluationSuite, string>
    suiteHints: Record<EvaluationSuite, string>
    noEvaluation: string
    secondOpinion: string
    secondOpinionNoModel: string
    secondOpinionNotMeasured: (model: string) => string
    secondOpinionOn: (accuracy: string, written: number) => string
    secondOpinionBelow: (accuracy: string, minimum: string) => string
    retraining: string
    retrain: string
    retrainHint: string
    retrainNotEnough: (missing: number) => string
    usableVerdicts: (usable: number, minimum: number) => string
    aiVerdicts: string
    aiVerdictsHint: string
    aiVerdictsNoModel: string
    aiVerdictsNotMeasured: (model: string) => string
    aiVerdictsBelow: (accuracy: string, minimum: string) => string
    aiVerdictsOn: (model: string, accuracy: string, written: number) => string
    retrainedAt: string
    verdictsColumn: string
    outcome: string
    promoted: string
    notPromoted: string
    feedback: string
    feedbackEmpty: string
    reopened: string
    review: string
    reviewWaiting: string
    reviewChecked: string
    seeWaiting: (count: number) => string
  }
  journal: {
    title: string
    columns: Record<'at' | 'analyst' | 'action' | 'alert' | 'detail', string>
    actions: Record<AlertAction, string>
    others: (count: Count) => string
    ofIncident: (count: number) => string
    empty: string
    summary: (total: number, page: number, pageCount: number) => string
  }
  // The list of the incidents and the page of one
  incidents: {
    title: string
    filterKind: string
    allKinds: string
    kinds: Record<IncidentKind, string>
    statuses: Record<Status | 'open', string>
    sort: string
    sorts: Record<'recent' | 'severity' | 'alerts', string>
    columns: Record<'incident' | 'kind' | 'severity' | 'alerts' | 'last' | 'status', string>
    number: (id: number) => string
    // The titles the interface composes when the model wrote none
    titles: {
      attack: (attack: string, src: string, dest: string) => string
      burst: (src: string) => string
      newSignature: (signature: string) => string
      other: (signature: string, src: string) => string
    }
    machines: (count: number) => string
    signatures: (count: number) => string
    openAlerts: (count: number) => string
    alertCount: (count: number) => string
    none: string
    noneYet: string
    summary: (total: number, page: number, pageCount: number) => string
    loading: string
    missing: string
    back: string
    namedBy: (model: string) => string
    secondOpinion: {
      title: string
      verdicts: Record<'attack' | 'ordinary' | 'unsure', string>
      measured: (model: string, accuracy: string, cases: number) => string
    }
    fields: Record<'number' | 'kind' | 'attack' | 'severity' | 'status' | 'alerts' | 'hosts' | 'signatures'
      | 'firstEvent' | 'lastEvent' | 'lastDetected' | 'merged', string>
    alertsValue: (total: Count, open: Count) => string
    sections: Record<'timeline' | 'chains' | 'hosts' | 'signatures' | 'recognized' | 'history' | 'alerts', string>
    sliceTitle: (moment: string, count: number) => string
    chainCount: (count: number) => string
    chainColumns: Record<'signature' | 'alerts', string>
    internal: string
    external: string
    allAlerts: (count: number) => string
  }
  // The buttons of the page of an incident
  incidentActions: {
    label: string
    acknowledgeHint: (count: number) => string
    closeHint: string
    confirm: (count: number) => string
    reopenHint: string
    applied: (count: number) => string
  }
  // The history of an incident
  incidentHistory: Record<Exclude<IncidentAction, 'close'>, (who: string) => string> & {
    grouped: string
    close: (who: string, verdict: string) => string
    alerts: (count: number) => string
  }
  // A long job, as it goes
  jobs: {
    status: Record<Job['status'], string>
    stages: Record<string, string>
    at: (time: string) => string
    failed: (error: string) => string
  }
  // The reports for management
  reports: {
    title: string
    generate: string
    generateHint: string
    none: string
    columns: Record<'created' | 'lang' | 'gate' | 'writer', string>
    gates: Record<Gate, string>
    byCode: string
    back: string
    loading: string
    missing: string
    print: string
    document: {
      title: string
      period: (from: string, to: string) => string
      generatedAt: (at: string) => string
      writtenByCode: string
      writtenByModel: (model: string) => string
      summary: string
      figures: string
      incidents: string
      days: string
      day: string
      received: string
      escalated: string
      models: string
      tier: string
      model: string
      calls: string
      succeeded: string
    }
    figures: Record<ReportFigure, string>
  }
}

// The names of the facts shown on the page of one alert
export type DetailField =
  | 'signature' | 'category' | 'severity' | 'status' | 'detectedAt' | 'eventTime'
  | 'assignee' | 'verdict' | 'resolvedAt' | 'incident' | 'review'
  | 'source' | 'destination' | 'protocol' | 'appProtocol' | 'direction' | 'flowStart' | 'flowAge'
  | 'packets' | 'bytes' | 'decision' | 'tier' | 'reason' | 'probability' | 'closestAttack' | 'timesInTraining'
  | 'signatureId' | 'revision' | 'ruleSeverity' | 'authorSeverity' | 'attackTarget' | 'affectedProduct'
  | 'ruleConfidence' | 'created' | 'updated' | 'siemRule' | 'siemLevel'
  | 'srcAlerts' | 'srcSignatures' | 'srcDestPorts' | 'pairAlerts' | 'signatureAlerts'

const fr: Messages = {
  appName: 'SIEM intelligent',
  menu: 'Menu',
  hideMenu: 'Masquer le menu',
  showMenu: 'Afficher le menu',
  pagesLabel: 'Pages',
  pages: {
    dashboard: 'Tableau de bord', incidents: 'Incidents', alerts: 'Alertes', detection: 'Détection', reports: 'Rapports',
    journal: 'Journal', settings: 'Réglages',
  },
  settings: 'Préférences',
  settingsPage: {
    claudeApi: 'API Claude (Anthropic)',
    keyState: 'Clé',
    keySource: 'Définie par',
    sources: { page: 'cette page', environment: "l'environnement (ANTHROPIC_API_KEY)" },
    keyNone: 'Aucune clé',
    keyActive: (models) => `Active, ${frNumber(models)} modèle${models > 1 ? 's' : ''} offert${models > 1 ? 's' : ''}`,
    keyRefused: (error) => `Inactive, ${error}`,
    keyLabel: "Clé de l'API",
    keyPlaceholder: 'sk-ant-…',
    keyReplacePlaceholder: 'Entrer une nouvelle clé pour remplacer celle en place',
    keySave: 'Enregistrer la clé',
    keyRemove: 'Retirer la clé',
    keyNote: "La clé est gardée dans la base de l'API et n'est jamais réaffichée. Les faits des incidents et les questions de l'analyste sont alors envoyés à Anthropic.",
    tiers: 'Modèle de chaque étage',
    provider: 'Fournisseur',
    providers: { lmstudio: 'LM Studio', ollama: 'Ollama', anthropic: 'API Claude' },
    providerClaudeHint: 'Demande une clé active',
    firstOffered: 'Le premier modèle offert',
    inUse: (model) => `En service, ${model}`,
    save: 'Appliquer',
    loading: 'Chargement des réglages…',
    localState: (available) => (available ? 'Répond' : 'Ne répond pas'),
    refresh: 'Rafraîchir la liste',
    modelLabel: 'Modèle',
    modelHint: 'Choisir dans la liste, ou taper le nom tel que le serveur le donne',
    howTo: 'Ajouter un modèle',
    openWeights: 'Modèle à poids ouverts, sur la machine',
    closedSource: "Modèle fermé, par l'API Claude",
    lmstudioSteps: [
      'Télécharger le modèle dans LM Studio (onglet Discover, ou lms get <nom>).',
      'Le charger avec une seule file (lms load <nom> --context-length 8192 --gpu max --parallel 1), ou laisser LM Studio le charger à la première demande.',
      'Rafraîchir la liste, puis le choisir pour un étage et appliquer.',
    ],
    ollamaSteps: ['Le télécharger (ollama pull <nom>).', 'Rafraîchir la liste, puis le choisir pour un étage et appliquer.'],
    noLocalSteps: ["Aucun serveur local n'est réglé (LLM_PROVIDER). Doc/assistant.md explique comment mettre en place LM Studio ou Ollama."],
    claudeSteps: [
      "Créer une clé sur console.anthropic.com et l'entrer ci-dessus. La page dit si l'API l'accepte.",
      "Choisir « API Claude » pour un étage et son modèle (Haiku 5.5 pour l'étage 2, Opus 5.5 pour l'étage 3), puis appliquer.",
      "Lancer l'évaluation, qui mesure le nouveau modèle et ouvre le second avis s'il passe 90 %.",
    ],
    models: 'Modèles de langue',
    other: 'Autre…',
    otherHint: 'Le nom du modèle tel que le serveur le donne',
    setup: {
      title: 'Mise en place',
      intro: "Ce qu'il faut pour que le tableau de bord travaille, dans l'ordre. L'API fait elle-même ce qu'elle peut faire ; le reste est une commande à lancer sur la machine, dans le dossier du projet.",
      copy: 'Copier',
      copied: 'Copié',
      states: { done: 'en place', todo: 'à faire', running: 'en cours', problem: 'à vérifier' },
      dataset: {
        title: 'Jeu de données CIC-IDS-2017',
        detail: (csv, pcaps, folder) => `${csv} fichiers de flux étiquetés et ${pcaps} captures dans ${folder}.`,
        todo: 'Télécharger GeneratedLabelledFlows.zip (dossier TrafficLabelling_) et les PCAPs, et les mettre dans le dossier CIC_DIR (voir .env et Doc/flux-alertes.md).',
        link: 'Page du jeu de données',
      },
      sensor: {
        title: 'Alertes du capteur (Suricata)',
        detail: (done, expected) => `${done} jour${done > 1 ? 's' : ''} de trafic sur ${expected} lu${done > 1 ? 's' : ''} par le capteur.`,
        todo: 'Faire lire les captures par Suricata, environ cinq minutes par jour de trafic.',
      },
      siem: {
        title: 'SIEM (Wazuh) et rejeu',
        detail: (status) => (status === 'connected' ? 'Le connecteur lit les alertes du SIEM.' : `Connecteur ${status}.`),
        todo: 'Démarrer le SIEM et le rejeu des alertes du capteur. Le SIEM met une à deux minutes à démarrer.',
      },
      alerts: {
        title: 'Alertes en cours de réception',
        detail: (stored, last) => `${stored} alertes reçues, la dernière le ${last}.`,
        none: 'Aucune alerte encore. Le rejeu démarre avec le SIEM et met une à deux minutes.',
        stalled: "Plus d'alerte depuis quelques minutes alors que le rejeu tourne. Après un arrêt brutal, Wazuh repart sans son analyseur d'alertes. Relancer ses services.",
      },
      labels: {
        title: 'Alertes étiquetées',
        detail: (count) => `${count} alertes étiquetées, les données d'entraînement du classifieur.`,
        todo: 'Rapprocher les alertes du capteur des flux étiquetés du jeu de données (quelques minutes). Demande les étapes 1 et 2.',
        run: 'Étiqueter',
      },
      classifier: {
        title: 'Classifieur du triage',
        detail: (at) => `Entraîné le ${at}.`,
        todo: 'Entraîner le classifieur sur les alertes étiquetées (trois minutes). Sans lui, tout est transmis aux analystes.',
        run: 'Entraîner',
      },
      languageModels: {
        title: 'Modèle de langue',
        ok: (tier2, tier3) => `Étage 2 sur ${tier2}, étage 3 sur ${tier3}.`,
        todo: (error) => `Aucun modèle ne répond (${error}).`,
        pull: 'Télécharger',
        pullHint: "Sur Ollama, l'API télécharge le modèle elle-même.",
        ollamaDown: 'Démarrer Ollama, puis rafraîchir.',
        claude: "Ou entrer une clé de l'API Claude ci-dessous et confier un étage à un modèle Claude.",
      },
      evaluations: {
        title: 'Évaluation des modèles',
        ok: 'Chaque modèle en service a passé les épreuves.',
        missing: (models) => `Pas encore évalué, ${models}. Les épreuves mesurent chaque modèle et ouvrent ou non le second avis.`,
        run: 'Évaluer',
      },
    },
  },
  theme: 'Thème',
  themeLight: 'Clair',
  themeDark: 'Sombre',
  language: 'Langue',
  analystName: "Nom de l'analyste",
  analystPlaceholder: 'Pour signer vos actions',
  someAnalyst: 'Un analyste',
  loading: 'Chargement…',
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
  filterSignature: 'Signature',
  allSeverities: 'Toutes',
  allStatuses: 'Tous',
  allSignatures: 'Toutes',
  reset: 'Réinitialiser',
  filterIncident: 'Incident',
  filterReview: 'Contrôle',
  removeFilter: 'Retirer ce filtre',
  reviewStates: { waiting: 'À vérifier', checked: 'Vérifiée' },
  moreFilters: {
    button: 'Filtres',
    title: 'Ordre et filtres des alertes',
    sort: 'Ordre',
    sorts: {
      recent: "Les plus récentes d'abord",
      oldest: "Les plus anciennes d'abord",
      severity: "Les plus graves d'abord",
      confidence: "La plus forte confiance d'abord",
    },
    triage: 'Décision du triage',
    allTriage: 'Toutes',
    triageOutcomes: { rules: 'Fermées par les règles', model: 'Fermées par le modèle', escalated: 'Transmises aux analystes' },
    attack: 'Attaque la plus probable selon le modèle',
    allAttacks: 'Toutes',
    address: 'Adresse IP (source ou destination)',
    addressPlaceholder: '192.168.10.8',
    addressInvalid: 'Une adresse IPv4 ou IPv6, sans masque',
    port: 'Port de destination',
    portPlaceholder: '443',
    portInvalid: 'Un nombre de 0 à 65535',
    period: 'Détectées entre',
    since: 'Du',
    until: 'Au',
    confidence: 'Confiance du modèle, au moins',
    anyConfidence: 'Toute',
    clear: 'Effacer',
    apply: 'Appliquer',
  },
  columns: {
    detectedAt: 'Détectée le',
    signature: 'Signature',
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
  pageSummary: (total, page, pageCount) => `${frNumber(total)} alerte${total > 1 ? 's' : ''} · page ${frNumber(page)} / ${frNumber(pageCount)}`,
  previous: 'Précédente',
  next: 'Suivante',
  percent: (value) => `${value} %`,
  backToAlerts: 'Alertes',
  loadingAlert: "Chargement de l'alerte…",
  alertMissing: "Cette alerte n'existe pas.",
  sections: {
    triage: 'Décision du triage',
    history: 'Historique',
    connection: 'Connexion',
    rule: 'Règle',
    context: 'Contexte vu par le modèle',
    raw: "L'alerte dans le SIEM",
  },
  appLayer: (protocol) => `Application : ${protocol}`,
  fields: {
    signature: 'Signature',
    category: 'Catégorie',
    severity: 'Sévérité',
    status: 'État',
    detectedAt: 'Levée par le SIEM',
    eventTime: 'Paquet vu par le capteur',
    assignee: 'Prise en charge par',
    verdict: 'Verdict',
    resolvedAt: 'Fermée par un analyste le',
    incident: 'Incident',
    review: 'Contrôle',
    source: 'Source',
    destination: 'Destination',
    protocol: 'Protocole',
    appProtocol: 'Protocole applicatif',
    direction: 'Sens',
    flowStart: 'Début du flux',
    flowAge: 'Âge du flux',
    packets: 'Paquets (vers le serveur / vers le client)',
    bytes: 'Octets (vers le serveur / vers le client)',
    decision: 'Décision',
    tier: 'Décidée par',
    reason: 'Raison',
    probability: "Probabilité que l'alerte soit vraie",
    closestAttack: 'Attaque la plus proche',
    timesInTraining: "Alertes de cette signature à l'entraînement",
    signatureId: 'Identifiant de la règle',
    revision: 'Révision',
    ruleSeverity: 'Priorité de la règle',
    authorSeverity: 'Sévérité selon ses auteurs',
    attackTarget: 'Cible',
    affectedProduct: 'Produit visé',
    ruleConfidence: 'Fiabilité de la règle',
    created: 'Créée le',
    updated: 'Mise à jour le',
    siemRule: 'Règle du SIEM',
    siemLevel: 'Niveau dans le SIEM',
    srcAlerts: 'Alertes de la source, dernière minute',
    srcSignatures: 'Signatures différentes de la source',
    srcDestPorts: 'Ports de destination différents de la source',
    pairAlerts: 'Alertes entre ces deux machines',
    signatureAlerts: 'Alertes de cette signature, dernière minute',
  },
  decision: { escalated: 'Transmise aux analystes', closed: 'Fermée' },
  tier: { rules: 'Les règles', model: 'Le modèle et le point de contrôle' },
  verdicts: {
    true_positive: 'Vraie attaque',
    benign_positive: 'Activité légitime',
    false_positive: 'Fausse alerte',
  },
  verdictHints: {
    true_positive: 'Une attaque réelle, à traiter comme un incident.',
    benign_positive: 'Une activité réelle, mais attendue ou autorisée : un test, de l\'administration.',
    false_positive: "La règle s'est déclenchée sans l'activité qu'elle décrit.",
  },
  reasonKinds: {
    burst: "Rafale d'alertes d'une même source",
    new_signature: 'Signature inconnue du modèle',
    other: 'Autre raison',
  },
  actions: {
    label: "Actions sur l'alerte",
    acknowledge: 'Prendre en charge',
    acknowledgeHint: 'Indiquer que vous traitez cette alerte',
    close: 'Fermer',
    closeHint: "Fermer l'alerte avec votre verdict",
    reopen: 'Rouvrir',
    reopenHint: "Remettre l'alerte parmi les nouvelles",
    review: 'Confirmer la fermeture',
    reviewHint: 'Confirmer que le triage a eu raison de fermer cette alerte',
    confirmReview: 'Confirmer',
    reopenMissedHint: "C'était une attaque : la remettre parmi les nouvelles, le triage l'a manquée",
    verdict: 'Verdict',
    note: 'Note',
    notePlaceholder: 'Facultative : ce qui justifie le verdict…',
    similar: (count) => `Fermer aussi les ${count} alertes ouvertes semblables`,
    similarHint: 'Même signature, même source',
    confirm: (count) => (count ? `Fermer les ${count} alertes` : "Fermer l'alerte"),
    cancel: 'Annuler',
    working: 'En cours…',
    failed: (reason) => `L'action a échoué : ${reason}`,
  },
  history: {
    escalated: 'Transmise aux analystes par le triage',
    closedByRules: 'Fermée par les règles',
    closedByModel: 'Fermée par le modèle',
    acknowledge: (who) => `${who} a pris en charge l'alerte`,
    close: (who, verdict) => `${who} a fermé l'alerte : ${verdict}`,
    reopen: (who) => `${who} a rouvert l'alerte`,
    comment: (who) => `${who} a ajouté une note`,
    review: (who, verdict) => `${who} a confirmé la fermeture : ${verdict}`,
    others: (count) => `et ${count} alertes semblables`,
    onIncident: (incident, count) => `sur tout l'incident ${incident}, ${frNumber(count)} alerte${count > 1 ? 's' : ''}`,
    notePlaceholder: 'Ajouter une note…',
    add: 'Ajouter',
  },
  assistant: {
    title: 'Assistant',
    open: "Ouvrir l'assistant",
    close: "Fermer l'assistant",
    model: (name) => `Modèle : ${name}`,
    about: {
      dashboard: 'le tableau de bord',
      incidents: 'la liste des incidents',
      incident: (id) => `l'incident nº ${id}`,
      alerts: 'la liste des alertes',
      alert: (id) => `l'alerte nº ${id}`,
      detection: 'la page Détection',
      reports: 'la liste des rapports',
      report: (id) => `le rapport nº ${id}`,
      journal: 'le journal',
      settings: 'les réglages',
    },
    hint: (about) => `Pose une question sur ${about}.`,
    keys: 'Entrée pour envoyer, Maj+Entrée pour aller à la ligne.',
    placeholder: 'Ta question…',
    send: 'Envoyer',
    stop: 'Arrêter',
    writing: 'Rédaction…',
    unavailable: (reason) => `L'assistant n'est pas disponible : ${reason}`,
    failed: (reason) => `La réponse a échoué : ${reason}`,
    truncated: 'La réponse a été coupée : elle dépassait la longueur permise au modèle.',
  },
  dashboard: {
    kpis: 'Indicateurs clés',
    threatLevel: 'Niveau de menace',
    levels: { low: 'Faible', medium: 'Modéré', high: 'Élevé', critical: 'Critique' },
    threatSub: (critical, high) => {
      const attacks = (count: number) => `${frNumber(count)} attaque${count > 1 ? 's' : ''}`
      if (critical && high) return `${attacks(critical)} critique${critical > 1 ? 's' : ''}, ${frNumber(high)} élevée${high > 1 ? 's' : ''}`
      if (critical) return `${attacks(critical)} critique${critical > 1 ? 's' : ''}`
      if (high) return `${attacks(high)} de gravité élevée`
      return 'Aucune attaque grave ouverte'
    },
    openIncidents: 'Incidents ouverts',
    openIncidentsSub: (attacks) => (attacks
      ? `dont ${frNumber(attacks)} attaque${attacks > 1 ? 's' : ''} reconnue${attacks > 1 ? 's' : ''}`
      : 'aucune attaque reconnue'),
    ackTime: 'Délai de prise en charge',
    ackTarget: (target) => `en moyenne · objectif : ${target}`,
    ackNone: 'aucune alerte prise en charge',
    received: 'Alertes reçues',
    receivedSub: (lastHour) => `${lastHour} dans la dernière heure`,
    automatic: 'Fermées sans analyste',
    automaticSub: (days, hours) => (days >= 1
      ? `≈ ${frNumber(days)} jour${days > 1 ? 's' : ''} de travail épargné${days > 1 ? 's' : ''}`
      : `≈ ${frNumber(hours)} h de travail épargnées`),
    automaticHint: (alerts, minutes, hours) =>
      `Estimation : ${alerts} alertes fermées sans analyste, à ${minutes} min de lecture chacune, en journées de ${hours} h`,
    escalated: 'Transmises aux analystes',
    escalatedSub: (incidents) => `regroupées en ${frNumber(incidents)} incident${incidents > 1 ? 's' : ''}`,
    activity: 'Activité',
    outcomes: {
      rules: 'Fermées par les règles',
      model: 'Fermées par le modèle',
      attack: 'Transmises : attaque reconnue',
      unusual: 'Transmises : activité inhabituelle',
    },
    hourTitle: (moment, total) => `${moment} : ${total} alertes`,
    firstIncidents: 'Attaques à traiter en premier',
    viewAll: 'Tout voir',
    noAttackOpen: 'Aucune attaque ouverte.',
    outcome: 'Issue des alertes',
    receivedCaption: 'alertes reçues',
    unusualHint: "Une rafale d'une source, ou une signature nouvelle pour le modèle",
    openOverview: 'Incidents ouverts',
    bySeverity: 'Par gravité',
    byKind: 'Par type',
    byTactic: (seen, all) => `Par tactique ATT&CK (${seen} sur ${all})`,
    noIncidentYet: 'Aucun incident ouvert.',
    attacks: 'Attaques reconnues',
    attackColumns: { attack: 'Attaque', tactic: 'Tactique', incidents: 'Incidents', alerts: 'Alertes' },
    openOf: (open) => `${frNumber(open)} encore ouvert${open > 1 ? 's' : ''}`,
    escalatedTrend: 'Alertes transmises par heure',
    byDay: 'Fermées sans analyste, par jour',
    dayTitle: (day, share, received) => `${day} : ${share} de ${received} alertes`,
    tacticNames: {
      reconnaissance: 'Reconnaissance',
      resource_development: 'Développement de ressources',
      initial_access: 'Accès initial',
      execution: 'Exécution',
      persistence: 'Persistance',
      privilege_escalation: 'Élévation de privilèges',
      defense_evasion: 'Contournement des défenses',
      credential_access: 'Accès aux identifiants',
      discovery: 'Découverte',
      lateral_movement: 'Mouvement latéral',
      collection: 'Collecte',
      command_and_control: 'Commande et contrôle',
      exfiltration: 'Exfiltration',
      impact: 'Impact',
    },
    nothingRecognized: "Le classifieur n'a encore reconnu aucune attaque.",
    response: "Réponse de l'équipe",
    handled: 'Prises en charge',
    resolved: 'Fermées par un analyste',
    timeToResolve: 'Délai moyen de fermeture',
    oldestWaiting: 'Plus ancienne en attente',
    verdicts: 'Verdicts',
    noAnalystYet: "Aucun analyste n'a encore traité d'alerte.",
    hosts: 'Machines et adresses en cause',
    internal: 'Machines du réseau',
    external: 'Adresses extérieures',
    nothingEscalated: "Aucune alerte n'a encore été transmise aux analystes.",
    system: 'État du système',
    siem: 'SIEM (Wazuh)',
    siemStates: { connected: 'Connecté', starting: 'Démarrage', disabled: 'Non configuré', unreachable: 'Injoignable' },
    lastAlert: 'Dernière alerte reçue',
    ago: (duration) => `il y a ${duration}`,
    never: 'Aucune',
    classifier: 'Classifieur du triage',
    classifierLoaded: 'Chargé',
    classifierMissing: 'Pas encore entraîné',
    modelTier: (tier) => `Modèle de l'étage ${tier}`,
    modelsUnavailable: 'Indisponible',
    modelCalls: (hours) => `Appels aux modèles (${hours} h)`,
    modelCallsValue: (calls, share) => `${frNumber(calls)} appel${calls > 1 ? 's' : ''}, ${share} réussis`,
    paused: (time) => `En pause jusqu'à ${time} après des échecs répétés`,
    noCalls: 'Aucun appel',
    review: 'Échantillon à revoir',
    reviewWaiting: (count) => `${count} en attente`,
  },
  detection: {
    recommendations: 'Recommandations',
    allClear: "Rien à signaler : aucune action n'est nécessaire.",
    advice: {
      siem_down: {
        title: () => 'Le SIEM ne répond pas',
        detail: (item) => `Le connecteur ne reçoit plus d'alertes : ${item.detail ?? ''}`,
      },
      critical_attacks: {
        title: (item) => `${frNumber(item.count ?? 0)} attaque${(item.count ?? 0) > 1 ? 's' : ''} critique${(item.count ?? 0) > 1 ? 's' : ''} en cours`,
        detail: () => "Des incidents que le classifieur a reconnus comme des attaques, de sévérité critique, sont encore ouverts.",
      },
      no_model: {
        title: () => 'Aucun modèle de langue',
        detail: (item) => `${item.detail ?? ''}. Les titres, les noms des incidents, l'assistant et les synthèses des rapports ne sont pas écrits.`,
      },
      model_paused: {
        title: (item) => `L'étage ${item.tier} est en pause`,
        detail: (item) => `Le modèle ${item.model ?? ''} a échoué cinq fois de suite : il n'est plus appelé pendant dix minutes.`,
      },
      model_failing: {
        title: (item) => `Le modèle de l'étage ${item.tier} réussit ${Math.round((item.share ?? 0) * 100)} % de ses appels`,
        detail: (item) => `${item.model ?? ''}, sur les dernières 24 heures. Un modèle plus capable, ou ses réglages, est à revoir.`,
      },
      review_waiting: {
        title: (item) => `${frNumber(item.count ?? 0)} alertes fermées à vérifier`,
        detail: () => "Tirées au hasard parmi ce que le triage a fermé : les vérifier montre s'il a manqué des attaques.",
      },
      retrain_ready: {
        title: (item) => `${frNumber(item.count ?? 0)} verdicts permettent de réentraîner le classifieur`,
        detail: () => "Le nouveau modèle ne remplace l'actuel que s'il ne fait pas moins bien, jour par jour.",
      },
      noisy_signature: {
        title: (item) => `« ${item.title_fr ?? item.signature ?? ''} » : ${frNumber(item.dismissed ?? 0)} alertes écartées par les analystes`,
        detail: (item) => `Aucune attaque confirmée sur ${frNumber(item.escalated ?? 0)} alertes transmises : une règle de bruit pourrait les fermer.`,
      },
      bursts: {
        title: (item) => `Les rafales font ${Math.round((item.share ?? 0) * 100)} % des alertes transmises`,
        detail: (item) => `${frNumber(item.alerts ?? 0)} alertes et ${frNumber(item.incidents ?? 0)} incidents ouverts : surtout des machines du réseau qui lèvent beaucoup d'alertes ordinaires.`,
      },
      new_signatures: {
        title: (item) => `${frNumber(item.count ?? 0)} signatures sont presque nouvelles pour le classifieur`,
        detail: (item) => `Peu vues à l'entraînement, leurs ${frNumber(item.alerts ?? 0)} alertes sont transmises par prudence ; les verdicts des analystes lui apprendront à les trier.`,
      },
      evaluate_models: {
        title: () => "Les modèles en service n'ont pas été évalués",
        detail: (item) => `${(item.models ?? []).join(', ')} : l'évaluation les compare aux précédents sur les mêmes cas.`,
      },
      titles_given_up: {
        title: (item) => `${frNumber(item.count ?? 0)} signatures sans titre écrit par le modèle`,
        detail: () => 'Le modèle a échoué trois fois sur chacune : elles gardent leur nom de règle.',
      },
    },
    actions: {
      seeAttacks: 'Voir les attaques',
      check: 'Vérifier',
      seeAlerts: 'Voir les alertes',
      seeIncidents: 'Voir les incidents',
      retrain: 'Réentraîner',
      seeHealth: 'Voir les modèles',
      evaluate: 'Évaluer',
    },
    rules: 'Règles de détection',
    rulesTable: {
      sort: 'Tri',
      sorts: { alerts: 'Les plus actives', escalated: 'Les plus transmises', last: 'Les plus récentes' },
      columns: { rule: 'Règle', severity: 'Sévérité', alerts: 'Alertes', handling: 'Traitement', verdicts: 'Verdicts', last: 'Dernière alerte' },
      handling: { rules: 'Fermées par les règles', model: 'Fermées par le classifieur', escalated: 'Transmises' },
      escalatedShare: (share) => `${share} transmises`,
      allRules: 'Toutes fermées par les règles',
      allClosed: 'Toutes fermées',
      rulesOnly: 'Fermée par les règles avant le classifieur',
      newToModel: (count) => (count
        ? `Presque nouvelle pour le classifieur : ${frNumber(count)} fois à l'entraînement`
        : 'Nouvelle pour le classifieur'),
      inTraining: (count) => `Vue ${frNumber(count)} fois à l'entraînement`,
      summary: (total, page, pageCount) => `${frNumber(total)} règle${total > 1 ? 's' : ''} · page ${frNumber(page)} / ${frNumber(pageCount)}`,
    },
    noise: 'Bruit filtré par les règles',
    notIp: 'Trames non IP',
    checkpoint: 'Pourquoi les alertes sont transmises',
    threshold: 'Transmise si le classifieur la trouve vraie à',
    thresholdValue: (percent) => `${percent} % ou plus`,
    newSignature: 'Ou si sa signature a été vue moins de',
    newSignatureValue: (count) => `${frNumber(count)} fois à l'entraînement`,
    burst: 'Ou si sa source a levé au moins',
    burstValue: (count) => `${frNumber(count)} alertes dans la dernière minute`,
    escalationKinds: {
      model: 'Le classifieur la trouve vraie',
      new_signature: 'Signature nouvelle pour le classifieur',
      burst: 'Rafale de la source',
      other: 'Autre raison',
    },
    closedByModel: 'Fermées par le classifieur',
    classifier: 'Classifieur du triage',
    algorithm: 'Modèle',
    algorithmValue: (name, library) => `${name} (${library === 'sklearn' ? 'scikit-learn' : library})`,
    classes: "Ce qu'il reconnaît",
    classesValue: (attacks) => `le trafic normal et ${attacks} attaques`,
    features: "Ce qu'il lit",
    featuresValue: (count) => `${count} caractéristiques par alerte`,
    trainedOn: 'Entraîné sur',
    trainedOnValue: (alerts, signatures) => `${alerts} alertes étiquetées de ${signatures} signatures`,
    trainedAt: 'Entraîné le',
    iterations: 'Arbres de décision',
    noModel: "Aucun modèle n'est entraîné : toutes les alertes qui passent les règles sont transmises.",
    randomTest: 'Alertes de test tirées au hasard',
    unseenDays: 'Par jour',
    realEscalated: 'Vraies alertes transmises',
    falseClosed: 'Fausses alertes fermées',
    day: 'Jour',
    noAttack: 'Aucune',
    days: {
      monday: 'Lundi', tuesday: 'Mardi', wednesday: 'Mercredi', thursday: 'Jeudi', friday: 'Vendredi',
      saturday: 'Samedi', sunday: 'Dimanche',
    },
    scores: 'Précision par attaque',
    label: 'Étiquette',
    precision: 'Précision',
    recall: 'Rappel',
    support: 'Alertes de test',
    grouping: 'Regroupement en incidents',
    incidentsTotal: 'Incidents',
    incidentsNamed: 'Nommés par le modèle de langue',
    perPass: 'Incidents par passe de la semaine',
    purity: 'Pureté',
    mixing: 'Incidents mêlant deux attaques, par passe',
    attack: 'Attaque',
    incidentsPerPass: 'Incidents par passe',
    inLargest: 'Part dans le plus grand',
    groupingNotMeasured: "Pas encore mesuré : lancer ml/evaluation/evaluate_incidents.py dans le conteneur de l'API.",
    models: 'Modèles de langue',
    healthHint: (hours) => `${hours} h`,
    provider: 'Serveur',
    state: 'État',
    available: 'Disponibles',
    unavailable: (reason) => `Indisponibles : ${reason}`,
    titlesByHand: 'Titres écrits à la main',
    titlesByModel: 'Titres écrits par le modèle',
    titlesGivenUp: 'Titres abandonnés après trois essais',
    tier: (number) => `Étage ${number}`,
    tierRoles: { 2: 'titres et noms des incidents', 3: 'assistant et rapports' },
    tierColumn: 'Étage',
    calls: 'Appels',
    succeeded: 'Réussis',
    latency: 'Durée moyenne',
    seconds: (value) => `${value.replace('.', ',')} s`,
    outcomesTitle: 'Issue des appels',
    outcomes: {
      ok: 'Réussi',
      truncated: 'Coupé par la longueur',
      empty: 'Réponse vide',
      invalid_json: 'JSON illisible',
      rejected: 'Refusé par le contrôle',
      timeout: 'Délai dépassé',
      unavailable: 'Modèle indisponible',
      error: 'Erreur',
      stopped: "Arrêté par l'analyste",
    },
    lastFailure: (tier, at, outcome) => `Dernier échec, ${tier} : ${outcome}, le ${at}`,
    evaluations: 'Évaluation des modèles de langue',
    evaluate: 'Évaluer',
    evaluateHint: "Rejouer les cas de l'évaluation sur les modèles chargés",
    evaluateUnavailable: 'Aucun modèle de langue disponible',
    suite: 'Épreuve',
    score: 'Note',
    cases: 'Cas',
    suites: {
      titles: 'Titres des signatures',
      incidents: 'Noms des incidents',
      assistant: "Réponses de l'assistant",
      second_opinion: 'Second avis sur les incidents',
      verdicts: 'Verdicts sur les alertes',
    },
    suiteHints: {
      verdicts: "Des alertes du rejeu, transmises ou fermées, vraies ou non d'après les étiquettes : le verdict du modèle est-il le bon ? Il ne donne de verdicts qu'à partir de 90 %.",
      titles: "Des signatures titrées à la main que le modèle n'a pas vues : le titre passe-t-il les contrôles, et à quel point ressemble-t-il à l'original ?",
      incidents: 'Les plus grands incidents : chaque adresse et chaque nombre du nom figurent-ils dans les faits ?',
      assistant: "Des questions d'analyste : la langue, les adresses et les nombres, le format, le oui ou non comparé à l'étiquette, la consigne cachée dans le trafic.",
      second_opinion: "Des incidents du rejeu, moitié attaques et moitié activité ordinaire d'après les étiquettes : l'avis du modèle est-il le bon ? Il n'est affiché qu'à partir de 90 %.",
    },
    noEvaluation: "Aucune évaluation pour l'instant.",
    secondOpinion: 'Second avis',
    secondOpinionNoModel: 'Aucun modèle de langue',
    secondOpinionNotMeasured: (model) => `Non affiché : ${model} n'a pas encore passé l'épreuve`,
    secondOpinionOn: (accuracy, written) => `Affiché : juste ${accuracy} des cas ; ${frNumber(written)} écrit${written > 1 ? 's' : ''}`,
    secondOpinionBelow: (accuracy, minimum) => `Non affiché : juste ${accuracy} des cas, sous les ${minimum} requis`,
    retraining: 'Réentraînement du classifieur',
    retrain: 'Réentraîner',
    retrainHint: "Réentraîner le classifieur avec les verdicts des analystes : il ne remplace le modèle actuel que s'il ne fait pas moins bien",
    retrainNotEnough: (missing) => `Il manque ${frNumber(missing)} verdict${missing > 1 ? 's' : ''} sur des alertes décidées par le classifieur`,
    aiVerdicts: 'Verdicts par le modèle',
    aiVerdictsHint: "Le modèle de l'étage 3 donne son verdict sur cent alertes, comme un analyste. Les alertes qu'il ferme ou rouvre comptent pour le réentraînement, et le journal les montre.",
    aiVerdictsNoModel: 'Aucun modèle de langue',
    aiVerdictsNotMeasured: (model) => `Verdicts par le modèle non ouverts, ${model} n'a pas encore passé l'épreuve des verdicts`,
    aiVerdictsBelow: (accuracy, minimum) => `Verdicts par le modèle non ouverts, juste ${accuracy} des cas, sous les ${minimum} requis`,
    aiVerdictsOn: (model, accuracy, written) => `${model} donne des verdicts, juste ${accuracy} des alertes étiquetées, ${frNumber(written)} donné${written > 1 ? 's' : ''}`,
    usableVerdicts: (usable, minimum) => `${frNumber(usable)} verdict${usable > 1 ? 's' : ''} utilisable${usable > 1 ? 's' : ''} sur les ${frNumber(minimum)} nécessaires`,
    retrainedAt: 'Date',
    verdictsColumn: 'Verdicts',
    outcome: 'Résultat',
    promoted: 'Gardé : il remplace le modèle',
    notPromoted: 'Refusé : le modèle reste',
    feedback: 'Retour des analystes',
    feedbackEmpty: "Aucun analyste n'a encore donné de verdict sur une alerte transmise.",
    reopened: 'Alertes fermées par le triage, rouvertes par un analyste',
    review: 'Échantillon de contrôle',
    reviewWaiting: 'Alertes à vérifier',
    reviewChecked: 'Alertes vérifiées',
    seeWaiting: (count) => (count > 1 ? `Voir les ${frNumber(count)} alertes à vérifier` : "Voir l'alerte à vérifier"),
  },
  journal: {
    title: 'Journal des actions',
    columns: { at: 'Date', analyst: 'Analyste', action: 'Action', alert: 'Alerte', detail: 'Détail' },
    actions: { acknowledge: 'Prise en charge', close: 'Fermeture', reopen: 'Réouverture', comment: 'Note', review: 'Contrôle' },
    others: (count) => `et ${count} semblables`,
    ofIncident: (count) => `${frNumber(count)} alerte${count > 1 ? 's' : ''} de l'incident`,
    empty: "Aucune action pour l'instant. Les prises en charge, les fermetures et les notes des analystes s'affichent ici.",
    summary: (total, page, pageCount) => `${frNumber(total)} action${total > 1 ? 's' : ''} · page ${frNumber(page)} / ${frNumber(pageCount)}`,
  },
  incidents: {
    title: 'Incidents',
    filterKind: 'Type',
    allKinds: 'Tous',
    kinds: { attack: 'Attaque reconnue', burst: "Rafale d'une source", new_signature: 'Signature nouvelle', other: 'Autre' },
    statuses: { open: 'Ouverts', new: 'Nouveaux', acknowledged: 'Pris en charge', closed: 'Fermés' },
    sort: 'Tri',
    sorts: { recent: 'Les plus récents', severity: 'Les plus graves', alerts: 'Les plus grands' },
    columns: { incident: 'Incident', kind: 'Type', severity: 'Sévérité', alerts: 'Alertes', last: 'Dernière alerte', status: 'État' },
    number: (id) => `#${id}`,
    titles: {
      attack: (attack, src, dest) => `${attack} : ${src} → ${dest}`,
      burst: (src) => `Rafale d'alertes de ${src}`,
      newSignature: (signature) => `Signature nouvelle : ${signature}`,
      other: (signature, src) => `${signature} (${src})`,
    },
    machines: (count) => `${frNumber(count)} machine${count > 1 ? 's' : ''}`,
    signatures: (count) => `${frNumber(count)} signature${count > 1 ? 's' : ''}`,
    openAlerts: (count) => `dont ${frNumber(count)} ouverte${count > 1 ? 's' : ''}`,
    alertCount: (count) => `${frNumber(count)} alerte${count > 1 ? 's' : ''}`,
    none: 'Aucun incident ne correspond à ces filtres.',
    noneYet: "Aucun incident pour l'instant. Les alertes transmises aux analystes y sont regroupées dès leur arrivée.",
    summary: (total, page, pageCount) => `${frNumber(total)} incident${total > 1 ? 's' : ''} · page ${frNumber(page)} / ${frNumber(pageCount)}`,
    loading: "Chargement de l'incident…",
    missing: "Cet incident n'existe pas.",
    back: 'Incidents',
    namedBy: (model) => `Écrit par le modèle ${model}`,
    secondOpinion: {
      title: 'Second avis',
      verdicts: {
        attack: 'les faits ressemblent à une attaque',
        ordinary: 'les faits ressemblent à une activité ordinaire',
        unsure: 'les faits ne permettent pas de trancher',
      },
      measured: (model, accuracy, cases) =>
        `Avis du modèle ${model}, juste ${accuracy} des ${frNumber(cases)} incidents étiquetés du rejeu. L'analyste décide.`,
    },
    fields: {
      number: 'Numéro',
      kind: 'Type',
      attack: 'Attaque reconnue',
      severity: 'Sévérité la plus haute',
      status: 'État',
      alerts: 'Alertes',
      hosts: 'Machines',
      signatures: 'Signatures',
      firstEvent: 'Premier paquet',
      lastEvent: 'Dernier paquet',
      lastDetected: 'Dernière alerte levée',
      merged: 'Incidents fusionnés',
    },
    alertsValue: (total, open) => `${total} (ouvertes : ${open})`,
    sections: {
      timeline: 'Chronologie',
      chains: 'Chaînes',
      hosts: 'Machines',
      signatures: 'Signatures',
      recognized: 'Ce que le modèle a reconnu',
      history: 'Historique',
      alerts: 'Dernières alertes',
    },
    sliceTitle: (moment, count) => `${moment} : ${frNumber(count)} alerte${count > 1 ? 's' : ''}`,
    chainCount: (count) => `${frNumber(count)} chaîne${count > 1 ? 's' : ''} en tout`,
    chainColumns: { signature: 'Signature et machines', alerts: 'Alertes' },
    internal: 'Machines du réseau',
    external: 'Adresses extérieures',
    allAlerts: (count) => (count > 1 ? `Voir les ${frNumber(count)} alertes` : "Voir l'alerte"),
  },
  incidentActions: {
    label: "Actions sur l'incident",
    acknowledgeHint: (count) => (count > 1
      ? `Prendre en charge les ${frNumber(count)} nouvelles alertes de l'incident`
      : "Prendre en charge la nouvelle alerte de l'incident"),
    closeHint: "Fermer toutes les alertes ouvertes de l'incident avec votre verdict",
    confirm: (count) => (count > 1 ? `Fermer les ${frNumber(count)} alertes ouvertes` : "Fermer l'alerte ouverte"),
    reopenHint: "Remettre les alertes de l'incident parmi les nouvelles",
    applied: (count) => `Appliqué à ${frNumber(count)} alerte${count > 1 ? 's' : ''}`,
  },
  incidentHistory: {
    grouped: 'Formé par le regroupement des alertes transmises',
    acknowledge: (who) => `${who} a pris en charge l'incident`,
    close: (who, verdict) => `${who} a fermé l'incident : ${verdict}`,
    reopen: (who) => `${who} a rouvert l'incident`,
    comment: (who) => `${who} a ajouté une note`,
    alerts: (count) => `${frNumber(count)} alerte${count > 1 ? 's' : ''}`,
  },
  jobs: {
    status: { queued: 'En attente', running: 'En cours', done: 'Terminé', failed: 'Échoué' },
    stages: {
      figures: 'Comptage des chiffres',
      prose: 'Rédaction de la synthèse',
      saving: 'Enregistrement',
      verdicts: 'Lecture des verdicts',
      data: 'Lecture des données étiquetées',
      days: 'Test jour par jour',
      candidate: 'Entraînement du candidat',
      promotion: 'Décision',
      titles: 'Titres des signatures',
      incidents: 'Noms des incidents',
      assistant: "Réponses de l'assistant",
      second_opinion: 'Second avis sur les incidents',
      pull: 'Téléchargement du modèle',
      judging: 'Verdicts du modèle',
      done: 'Terminé',
    },
    at: (time) => `à ${time}`,
    failed: (error) => `Échec : ${error}`,
  },
  reports: {
    title: 'Rapports',
    generate: 'Générer un rapport',
    generateHint: "Écrire un rapport pour la direction, dans la langue de l'interface",
    none: "Aucun rapport pour l'instant.",
    columns: { created: 'Écrit le', lang: 'Langue', gate: 'Contrôle du texte', writer: 'Synthèse écrite par' },
    gates: { pass: 'Vérifiée', warn: 'Sans modèle', fail: 'Texte refusé' },
    byCode: 'Le code',
    back: 'Rapports',
    loading: 'Chargement du rapport…',
    missing: "Ce rapport n'existe pas.",
    print: 'Imprimer',
    document: {
      title: 'Rapport de sécurité',
      period: (from, to) => `Trafic capturé à partir du ${from} · dernière alerte reçue le ${to}`,
      generatedAt: (at) => `Écrit le ${at}`,
      writtenByCode: 'Synthèse écrite par le code',
      writtenByModel: (model) => `Synthèse écrite par le modèle ${model}`,
      summary: 'Synthèse',
      figures: 'Chiffres',
      incidents: 'Incidents principaux',
      days: 'Par jour du trafic',
      day: 'Jour',
      received: 'Reçues',
      escalated: 'Transmises',
      models: 'Modèles de langue',
      tier: 'Étage',
      model: 'Modèle',
      calls: 'Appels',
      succeeded: 'Réussis',
    },
    figures: {
      received: 'Alertes reçues du SIEM',
      closed_automatically: 'Fermées sans analyste',
      closed_by_the_rules: 'Fermées par les règles',
      closed_by_the_classifier: 'Fermées par le classifieur',
      escalated_to_the_team: "Transmises à l'équipe",
      incidents: 'Incidents',
      open_incidents: 'Incidents encore ouverts',
      confirmed_attacks: 'Attaques confirmées',
      false_alarms_found_by_the_team: "Fausses alertes relevées par l'équipe",
      legitimate_activity_found_by_the_team: "Activités légitimes relevées par l'équipe",
      actions_of_the_team: "Actions de l'équipe",
      mean_seconds_to_acknowledge: 'Délai moyen de prise en charge',
      mean_seconds_to_close: 'Délai moyen de fermeture',
      closed_alerts_waiting_for_a_check: 'Alertes fermées en attente de contrôle',
    },
  },
}

const en: Messages = {
  appName: 'Intelligent SIEM',
  menu: 'Menu',
  hideMenu: 'Hide the menu',
  showMenu: 'Show the menu',
  pagesLabel: 'Pages',
  pages: {
    dashboard: 'Dashboard', incidents: 'Incidents', alerts: 'Alerts', detection: 'Detection', reports: 'Reports',
    journal: 'Activity', settings: 'Settings',
  },
  settings: 'Preferences',
  settingsPage: {
    claudeApi: 'Claude API (Anthropic)',
    keyState: 'Key',
    keySource: 'Set by',
    sources: { page: 'this page', environment: 'the environment (ANTHROPIC_API_KEY)' },
    keyNone: 'No key',
    keyActive: (models) => `Active, ${enNumber(models)} model${models === 1 ? '' : 's'} offered`,
    keyRefused: (error) => `Inactive, ${error}`,
    keyLabel: 'API key',
    keyPlaceholder: 'sk-ant-…',
    keyReplacePlaceholder: 'Enter a new key to replace the one in place',
    keySave: 'Save the key',
    keyRemove: 'Remove the key',
    keyNote: 'The key is kept in the database of the API and never shown again. The facts of the incidents and the questions of the analyst are then sent to Anthropic.',
    tiers: 'Model of each tier',
    provider: 'Provider',
    providers: { lmstudio: 'LM Studio', ollama: 'Ollama', anthropic: 'Claude API' },
    providerClaudeHint: 'Needs an active key',
    firstOffered: 'The first model offered',
    inUse: (model) => `In use, ${model}`,
    save: 'Apply',
    loading: 'Loading the settings…',
    localState: (available) => (available ? 'Answers' : 'Does not answer'),
    refresh: 'Refresh the list',
    modelLabel: 'Model',
    modelHint: 'Pick from the list, or type the name as the server gives it',
    howTo: 'Adding a model',
    openWeights: 'Open-weight model, on this machine',
    closedSource: 'Closed model, through the Claude API',
    lmstudioSteps: [
      'Download the model in LM Studio (Discover tab, or lms get <name>).',
      'Load it with a single slot (lms load <name> --context-length 8192 --gpu max --parallel 1), or let LM Studio load it at the first request.',
      'Refresh the list, then pick it for a tier and apply.',
    ],
    ollamaSteps: ['Pull it (ollama pull <name>).', 'Refresh the list, then pick it for a tier and apply.'],
    noLocalSteps: ['No local server is set (LLM_PROVIDER). Doc/assistant.md explains how to set up LM Studio or Ollama.'],
    claudeSteps: [
      'Create a key on console.anthropic.com and enter it above. The page says whether the API accepts it.',
      'Pick "Claude API" for a tier and its model (Haiku 5.5 for tier 2, Opus 5.5 for tier 3), then apply.',
      'Run the evaluation, which measures the new model and opens the second opinion if it passes 90%.',
    ],
    models: 'Language models',
    other: 'Other…',
    otherHint: 'The name of the model as the server gives it',
    setup: {
      title: 'Setup',
      intro: 'What the dashboard needs to work, in order. The API does itself what it can; the rest is a command to run on the machine, in the folder of the project.',
      copy: 'Copy',
      copied: 'Copied',
      states: { done: 'in place', todo: 'to do', running: 'running', problem: 'to check' },
      dataset: {
        title: 'CIC-IDS-2017 dataset',
        detail: (csv, pcaps, folder) => `${csv} labelled flow files and ${pcaps} captures in ${folder}.`,
        todo: 'Download GeneratedLabelledFlows.zip (folder TrafficLabelling_) and the PCAPs, and put them in the CIC_DIR folder (see .env and Doc/flux-alertes.md).',
        link: 'Dataset page',
      },
      sensor: {
        title: 'Sensor alerts (Suricata)',
        detail: (done, expected) => `${done} of ${expected} days of traffic read by the sensor.`,
        todo: 'Have Suricata read the captures, about five minutes per day of traffic.',
      },
      siem: {
        title: 'SIEM (Wazuh) and replay',
        detail: (status) => (status === 'connected' ? 'The connector reads the alerts of the SIEM.' : `Connector ${status}.`),
        todo: 'Start the SIEM and the replay of the sensor alerts. The SIEM takes a minute or two to start.',
      },
      alerts: {
        title: 'Alerts arriving',
        detail: (stored, last) => `${stored} alerts received, the last one on ${last}.`,
        none: 'No alert yet. The replay starts with the SIEM and takes a minute or two.',
        stalled: 'No alert for a few minutes while the replay runs. After an unclean stop, Wazuh comes back without its alert analyser. Restart its services.',
      },
      labels: {
        title: 'Labelled alerts',
        detail: (count) => `${count} labelled alerts, the training data of the classifier.`,
        todo: 'Match the sensor alerts with the labelled flows of the dataset (a few minutes). Needs steps 1 and 2.',
        run: 'Label',
      },
      classifier: {
        title: 'Triage classifier',
        detail: (at) => `Trained on ${at}.`,
        todo: 'Train the classifier on the labelled alerts (three minutes). Without it, everything is escalated to the analysts.',
        run: 'Train',
      },
      languageModels: {
        title: 'Language model',
        ok: (tier2, tier3) => `Tier 2 on ${tier2}, tier 3 on ${tier3}.`,
        todo: (error) => `No model answers (${error}).`,
        pull: 'Download',
        pullHint: 'On Ollama, the API downloads the model itself.',
        ollamaDown: 'Start Ollama, then refresh.',
        claude: 'Or enter a key of the Claude API below and give a tier to a Claude model.',
      },
      evaluations: {
        title: 'Evaluation of the models',
        ok: 'Every model in use has taken the tests.',
        missing: (models) => `Not evaluated yet, ${models}. The tests measure each model and open the second opinion or not.`,
        run: 'Evaluate',
      },
    },
  },
  theme: 'Theme',
  themeLight: 'Light',
  themeDark: 'Dark',
  language: 'Language',
  analystName: 'Analyst name',
  analystPlaceholder: 'To sign your actions',
  someAnalyst: 'An analyst',
  loading: 'Loading…',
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
  filterSignature: 'Signature',
  allSeverities: 'All',
  allStatuses: 'All',
  allSignatures: 'All',
  reset: 'Reset',
  filterIncident: 'Incident',
  filterReview: 'Check',
  removeFilter: 'Remove this filter',
  reviewStates: { waiting: 'To check', checked: 'Checked' },
  moreFilters: {
    button: 'Filters',
    title: 'Order and filters of the alerts',
    sort: 'Order',
    sorts: { recent: 'Newest first', oldest: 'Oldest first', severity: 'Most severe first', confidence: 'Highest confidence first' },
    triage: 'Triage decision',
    allTriage: 'All',
    triageOutcomes: { rules: 'Closed by the rules', model: 'Closed by the model', escalated: 'Escalated to the analysts' },
    attack: 'Most likely attack according to the model',
    allAttacks: 'All',
    address: 'IP address (source or destination)',
    addressPlaceholder: '192.168.10.8',
    addressInvalid: 'An IPv4 or IPv6 address, without a mask',
    port: 'Destination port',
    portPlaceholder: '443',
    portInvalid: 'A number from 0 to 65535',
    period: 'Detected between',
    since: 'From',
    until: 'To',
    confidence: 'Model confidence, at least',
    anyConfidence: 'Any',
    clear: 'Clear',
    apply: 'Apply',
  },
  columns: {
    detectedAt: 'Detected at',
    signature: 'Signature',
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
  pageSummary: (total, page, pageCount) => `${enNumber(total)} alert${total === 1 ? '' : 's'} · page ${enNumber(page)} / ${enNumber(pageCount)}`,
  previous: 'Previous',
  next: 'Next',
  percent: (value) => `${value}%`,
  backToAlerts: 'Alerts',
  loadingAlert: 'Loading the alert…',
  alertMissing: 'This alert does not exist.',
  sections: {
    triage: 'Triage decision',
    history: 'History',
    connection: 'Connection',
    rule: 'Rule',
    context: 'Context seen by the model',
    raw: 'The alert in the SIEM',
  },
  appLayer: (protocol) => `Application: ${protocol}`,
  fields: {
    signature: 'Signature',
    category: 'Category',
    severity: 'Severity',
    status: 'Status',
    detectedAt: 'Raised by the SIEM',
    eventTime: 'Packet seen by the sensor',
    assignee: 'Acknowledged by',
    verdict: 'Verdict',
    resolvedAt: 'Closed by an analyst on',
    incident: 'Incident',
    review: 'Check',
    source: 'Source',
    destination: 'Destination',
    protocol: 'Protocol',
    appProtocol: 'Application protocol',
    direction: 'Direction',
    flowStart: 'Flow start',
    flowAge: 'Flow age',
    packets: 'Packets (to server / to client)',
    bytes: 'Bytes (to server / to client)',
    decision: 'Decision',
    tier: 'Decided by',
    reason: 'Reason',
    probability: 'Probability that the alert is real',
    closestAttack: 'Closest attack',
    timesInTraining: 'Alerts of this signature in training',
    signatureId: 'Rule ID',
    revision: 'Revision',
    ruleSeverity: 'Rule priority',
    authorSeverity: 'Severity according to its authors',
    attackTarget: 'Target',
    affectedProduct: 'Affected product',
    ruleConfidence: 'Rule confidence',
    created: 'Created',
    updated: 'Updated',
    siemRule: 'SIEM rule',
    siemLevel: 'Level in the SIEM',
    srcAlerts: 'Alerts from the source, last minute',
    srcSignatures: 'Distinct signatures from the source',
    srcDestPorts: 'Distinct destination ports from the source',
    pairAlerts: 'Alerts between these two machines',
    signatureAlerts: 'Alerts of this signature, last minute',
  },
  decision: { escalated: 'Escalated to the analysts', closed: 'Closed' },
  tier: { rules: 'The rules', model: 'The model and the checkpoint' },
  verdicts: {
    true_positive: 'Real attack',
    benign_positive: 'Legitimate activity',
    false_positive: 'False alarm',
  },
  verdictHints: {
    true_positive: 'A real attack, to be handled as an incident.',
    benign_positive: 'Real activity, but expected or authorized: a test, administration.',
    false_positive: 'The rule fired without the activity it describes.',
  },
  reasonKinds: {
    burst: 'Burst of alerts from one source',
    new_signature: 'Signature unknown to the model',
    other: 'Other reason',
  },
  actions: {
    label: 'Actions on the alert',
    acknowledge: 'Acknowledge',
    acknowledgeHint: 'Show that you are handling this alert',
    close: 'Close',
    closeHint: 'Close the alert with your verdict',
    reopen: 'Reopen',
    reopenHint: 'Put the alert back among the new ones',
    review: 'Confirm the closing',
    reviewHint: 'Confirm that the triage was right to close this alert',
    confirmReview: 'Confirm',
    reopenMissedHint: 'It was an attack: put it back among the new ones, the triage missed it',
    verdict: 'Verdict',
    note: 'Note',
    notePlaceholder: 'Optional: what supports the verdict…',
    similar: (count) => `Also close the ${count} similar open alerts`,
    similarHint: 'Same signature, same source',
    confirm: (count) => (count ? `Close the ${count} alerts` : 'Close the alert'),
    cancel: 'Cancel',
    working: 'Working…',
    failed: (reason) => `The action failed: ${reason}`,
  },
  history: {
    escalated: 'Escalated to the analysts by the triage',
    closedByRules: 'Closed by the rules',
    closedByModel: 'Closed by the model',
    acknowledge: (who) => `${who} acknowledged the alert`,
    close: (who, verdict) => `${who} closed the alert: ${verdict}`,
    reopen: (who) => `${who} reopened the alert`,
    comment: (who) => `${who} added a note`,
    review: (who, verdict) => `${who} confirmed the closing: ${verdict}`,
    others: (count) => `and ${count} similar alerts`,
    onIncident: (incident, count) => `on the whole incident ${incident}, ${enNumber(count)} alert${count === 1 ? '' : 's'}`,
    notePlaceholder: 'Add a note…',
    add: 'Add',
  },
  assistant: {
    title: 'Assistant',
    open: 'Open the assistant',
    close: 'Close the assistant',
    model: (name) => `Model: ${name}`,
    about: {
      dashboard: 'the dashboard',
      incidents: 'the list of the incidents',
      incident: (id) => `incident ${id}`,
      alerts: 'the list of the alerts',
      alert: (id) => `alert ${id}`,
      detection: 'the Detection page',
      reports: 'the list of the reports',
      report: (id) => `report ${id}`,
      journal: 'the journal',
      settings: 'the settings',
    },
    hint: (about) => `Ask a question about ${about}.`,
    keys: 'Enter to send, Shift+Enter for a new line.',
    placeholder: 'Your question…',
    send: 'Send',
    stop: 'Stop',
    writing: 'Writing…',
    unavailable: (reason) => `The assistant is not available: ${reason}`,
    failed: (reason) => `The answer failed: ${reason}`,
    truncated: 'The answer was cut: it was longer than the model is allowed to write.',
  },
  dashboard: {
    kpis: 'Key figures',
    threatLevel: 'Threat level',
    levels: { low: 'Low', medium: 'Moderate', high: 'High', critical: 'Critical' },
    threatSub: (critical, high) => {
      const attacks = (count: number) => `${enNumber(count)} ${count === 1 ? 'attack' : 'attacks'}`
      if (critical && high) return `${enNumber(critical)} critical ${critical === 1 ? 'attack' : 'attacks'}, ${enNumber(high)} high`
      if (critical) return `${enNumber(critical)} critical ${critical === 1 ? 'attack' : 'attacks'}`
      if (high) return `${attacks(high)} of high severity`
      return 'No serious attack open'
    },
    openIncidents: 'Open incidents',
    openIncidentsSub: (attacks) => (attacks
      ? `including ${enNumber(attacks)} recognized attack${attacks === 1 ? '' : 's'}`
      : 'no recognized attack'),
    ackTime: 'Time to acknowledge',
    ackTarget: (target) => `on average · target: ${target}`,
    ackNone: 'no alert acknowledged yet',
    received: 'Alerts received',
    receivedSub: (lastHour) => `${lastHour} in the last hour`,
    automatic: 'Closed automatically',
    automaticSub: (days, hours) => (days >= 1
      ? `≈ ${enNumber(days)} day${days === 1 ? '' : 's'} of work saved`
      : `≈ ${enNumber(hours)} h of work saved`),
    automaticHint: (alerts, minutes, hours) =>
      `Estimate: ${alerts} alerts closed without an analyst, at ${minutes} min of reading each, in ${hours}-hour working days`,
    escalated: 'Escalated to analysts',
    escalatedSub: (incidents) => `grouped into ${enNumber(incidents)} incident${incidents === 1 ? '' : 's'}`,
    activity: 'Activity',
    outcomes: {
      rules: 'Closed by the rules',
      model: 'Closed by the model',
      attack: 'Escalated: recognized attack',
      unusual: 'Escalated: unusual activity',
    },
    hourTitle: (moment, total) => `${moment}: ${total} alerts`,
    firstIncidents: 'Attacks to handle first',
    viewAll: 'View all',
    noAttackOpen: 'No open attack.',
    outcome: 'What became of the alerts',
    receivedCaption: 'alerts received',
    unusualHint: 'A burst from one source, or a signature new to the model',
    openOverview: 'Open incidents',
    bySeverity: 'By severity',
    byKind: 'By kind',
    byTactic: (seen, all) => `By ATT&CK tactic (${seen} of ${all})`,
    noIncidentYet: 'No open incident.',
    attacks: 'Recognized attacks',
    attackColumns: { attack: 'Attack', tactic: 'Tactic', incidents: 'Incidents', alerts: 'Alerts' },
    openOf: (open) => `${enNumber(open)} still open`,
    escalatedTrend: 'Escalated alerts per hour',
    byDay: 'Closed automatically, per day',
    dayTitle: (day, share, received) => `${day}: ${share} of ${received} alerts`,
    tacticNames: {
      reconnaissance: 'Reconnaissance',
      resource_development: 'Resource Development',
      initial_access: 'Initial Access',
      execution: 'Execution',
      persistence: 'Persistence',
      privilege_escalation: 'Privilege Escalation',
      defense_evasion: 'Defense Evasion',
      credential_access: 'Credential Access',
      discovery: 'Discovery',
      lateral_movement: 'Lateral Movement',
      collection: 'Collection',
      command_and_control: 'Command and Control',
      exfiltration: 'Exfiltration',
      impact: 'Impact',
    },
    nothingRecognized: 'The classifier has not recognized any attack yet.',
    response: 'Team response',
    handled: 'Acknowledged',
    resolved: 'Closed by an analyst',
    timeToResolve: 'Mean time to close',
    oldestWaiting: 'Oldest waiting',
    verdicts: 'Verdicts',
    noAnalystYet: 'No analyst has handled an alert yet.',
    hosts: 'Machines and addresses involved',
    internal: 'Network machines',
    external: 'Outside addresses',
    nothingEscalated: 'No alert has been escalated to the analysts yet.',
    system: 'System status',
    siem: 'SIEM (Wazuh)',
    siemStates: { connected: 'Connected', starting: 'Starting', disabled: 'Not configured', unreachable: 'Unreachable' },
    lastAlert: 'Last alert received',
    ago: (duration) => `${duration} ago`,
    never: 'None',
    classifier: 'Triage classifier',
    classifierLoaded: 'Loaded',
    classifierMissing: 'Not trained yet',
    modelTier: (tier) => `Tier ${tier} model`,
    modelsUnavailable: 'Unavailable',
    modelCalls: (hours) => `Calls to the models (${hours} h)`,
    modelCallsValue: (calls, share) => `${enNumber(calls)} call${calls === 1 ? '' : 's'}, ${share} succeeded`,
    paused: (time) => `Paused until ${time} after repeated failures`,
    noCalls: 'No call',
    review: 'Sample to review',
    reviewWaiting: (count) => `${count} waiting`,
  },
  detection: {
    recommendations: 'Recommendations',
    allClear: 'Nothing to report: no action is needed.',
    advice: {
      siem_down: {
        title: () => 'The SIEM does not answer',
        detail: (item) => `The connector no longer receives alerts: ${item.detail ?? ''}`,
      },
      critical_attacks: {
        title: (item) => `${enNumber(item.count ?? 0)} critical attack${item.count === 1 ? '' : 's'} under way`,
        detail: () => 'Incidents the classifier recognized as attacks, of critical severity, are still open.',
      },
      no_model: {
        title: () => 'No language model',
        detail: (item) => `${item.detail ?? ''}. The titles, the names of the incidents, the assistant and the summaries of the reports are not written.`,
      },
      model_paused: {
        title: (item) => `Tier ${item.tier} is paused`,
        detail: (item) => `The model ${item.model ?? ''} failed five times in a row: it is not called for ten minutes.`,
      },
      model_failing: {
        title: (item) => `The model of tier ${item.tier} succeeds in ${Math.round((item.share ?? 0) * 100)}% of its calls`,
        detail: (item) => `${item.model ?? ''}, over the last 24 hours. A more capable model, or its settings, is worth a look.`,
      },
      review_waiting: {
        title: (item) => `${enNumber(item.count ?? 0)} closed alerts to check`,
        detail: () => 'Drawn at random among what the triage closed: checking them shows whether it missed attacks.',
      },
      retrain_ready: {
        title: (item) => `${enNumber(item.count ?? 0)} verdicts allow retraining the classifier`,
        detail: () => 'The new model replaces the current one only if it does no worse, day by day.',
      },
      noisy_signature: {
        title: (item) => `"${item.title_en ?? item.signature ?? ''}": ${enNumber(item.dismissed ?? 0)} alerts dismissed by the analysts`,
        detail: (item) => `No attack confirmed among ${enNumber(item.escalated ?? 0)} escalated alerts: a noise rule could close them.`,
      },
      bursts: {
        title: (item) => `Bursts are ${Math.round((item.share ?? 0) * 100)}% of the escalated alerts`,
        detail: (item) => `${enNumber(item.alerts ?? 0)} alerts and ${enNumber(item.incidents ?? 0)} open incidents: mostly machines of the network raising many ordinary alerts.`,
      },
      new_signatures: {
        title: (item) => `${enNumber(item.count ?? 0)} signatures are almost new to the classifier`,
        detail: (item) => `Hardly seen in training, their ${enNumber(item.alerts ?? 0)} alerts are escalated to be safe; the verdicts of the analysts will teach it to sort them.`,
      },
      evaluate_models: {
        title: () => 'The models in service have not been evaluated',
        detail: (item) => `${(item.models ?? []).join(', ')}: the evaluation compares them with the previous ones on the same cases.`,
      },
      titles_given_up: {
        title: (item) => `${enNumber(item.count ?? 0)} signatures without a title written by the model`,
        detail: () => 'The model failed three times on each: they keep the name of their rule.',
      },
    },
    actions: {
      seeAttacks: 'See the attacks',
      check: 'Check',
      seeAlerts: 'See the alerts',
      seeIncidents: 'See the incidents',
      retrain: 'Retrain',
      seeHealth: 'See the models',
      evaluate: 'Evaluate',
    },
    rules: 'Detection rules',
    rulesTable: {
      sort: 'Sort',
      sorts: { alerts: 'Most active', escalated: 'Most escalated', last: 'Most recent' },
      columns: { rule: 'Rule', severity: 'Severity', alerts: 'Alerts', handling: 'Handling', verdicts: 'Verdicts', last: 'Last alert' },
      handling: { rules: 'Closed by the rules', model: 'Closed by the classifier', escalated: 'Escalated' },
      escalatedShare: (share) => `${share} escalated`,
      allRules: 'All closed by the rules',
      allClosed: 'All closed',
      rulesOnly: 'Closed by the rules before the classifier',
      newToModel: (count) => (count ? `Almost new to the classifier: ${enNumber(count)} times in training` : 'New to the classifier'),
      inTraining: (count) => `Seen ${enNumber(count)} times in training`,
      summary: (total, page, pageCount) => `${enNumber(total)} rule${total === 1 ? '' : 's'} · page ${enNumber(page)} / ${enNumber(pageCount)}`,
    },
    noise: 'Noise filtered by the rules',
    notIp: 'Non-IP frames',
    checkpoint: 'Why alerts are escalated',
    threshold: 'Escalated if the classifier finds it real at',
    thresholdValue: (percent) => `${percent}% or more`,
    newSignature: 'Or if its signature was seen fewer than',
    newSignatureValue: (count) => `${enNumber(count)} times in training`,
    burst: 'Or if its source raised at least',
    burstValue: (count) => `${enNumber(count)} alerts in the last minute`,
    escalationKinds: {
      model: 'The classifier finds it real',
      new_signature: 'Signature new to the classifier',
      burst: 'Burst from the source',
      other: 'Other reason',
    },
    closedByModel: 'Closed by the classifier',
    classifier: 'Triage classifier',
    algorithm: 'Model',
    algorithmValue: (name, library) => `${name} (${library === 'sklearn' ? 'scikit-learn' : library})`,
    classes: 'What it recognizes',
    classesValue: (attacks) => `normal traffic and ${attacks} attacks`,
    features: 'What it reads',
    featuresValue: (count) => `${count} features per alert`,
    trainedOn: 'Trained on',
    trainedOnValue: (alerts, signatures) => `${alerts} labelled alerts of ${signatures} signatures`,
    trainedAt: 'Trained on',
    iterations: 'Decision trees',
    noModel: 'No model is trained: every alert that passes the rules is escalated.',
    randomTest: 'Test alerts drawn at random',
    unseenDays: 'Per day',
    realEscalated: 'Real alerts escalated',
    falseClosed: 'False alarms closed',
    day: 'Day',
    noAttack: 'None',
    days: {
      monday: 'Monday', tuesday: 'Tuesday', wednesday: 'Wednesday', thursday: 'Thursday', friday: 'Friday',
      saturday: 'Saturday', sunday: 'Sunday',
    },
    scores: 'Precision per attack',
    label: 'Label',
    precision: 'Precision',
    recall: 'Recall',
    support: 'Test alerts',
    grouping: 'Grouping in incidents',
    incidentsTotal: 'Incidents',
    incidentsNamed: 'Named by the language model',
    perPass: 'Incidents per pass of the week',
    purity: 'Purity',
    mixing: 'Incidents mixing two attacks, per pass',
    attack: 'Attack',
    incidentsPerPass: 'Incidents per pass',
    inLargest: 'Share in the largest',
    groupingNotMeasured: 'Not measured yet: run ml/evaluation/evaluate_incidents.py in the container of the API.',
    models: 'Language models',
    healthHint: (hours) => `${hours} h`,
    provider: 'Server',
    state: 'Status',
    available: 'Available',
    unavailable: (reason) => `Unavailable: ${reason}`,
    titlesByHand: 'Titles written by hand',
    titlesByModel: 'Titles written by the model',
    titlesGivenUp: 'Titles given up after three attempts',
    tier: (number) => `Tier ${number}`,
    tierRoles: { 2: 'titles and names of incidents', 3: 'assistant and reports' },
    tierColumn: 'Tier',
    calls: 'Calls',
    succeeded: 'Succeeded',
    latency: 'Mean time',
    seconds: (value) => `${value} s`,
    outcomesTitle: 'Outcome of the calls',
    outcomes: {
      ok: 'Succeeded',
      truncated: 'Cut by the length limit',
      empty: 'Empty answer',
      invalid_json: 'Unreadable JSON',
      rejected: 'Refused by the check',
      timeout: 'Timed out',
      unavailable: 'Model unavailable',
      error: 'Error',
      stopped: 'Stopped by the analyst',
    },
    lastFailure: (tier, at, outcome) => `Last failure, ${tier}: ${outcome}, on ${at}`,
    evaluations: 'Evaluation of the language models',
    evaluate: 'Evaluate',
    evaluateHint: 'Run the cases of the evaluation on the loaded models',
    evaluateUnavailable: 'No language model available',
    suite: 'Suite',
    score: 'Score',
    cases: 'Cases',
    suites: {
      titles: 'Titles of signatures',
      incidents: 'Names of incidents',
      assistant: 'Answers of the assistant',
      second_opinion: 'Second opinion on incidents',
      verdicts: 'Verdicts on alerts',
    },
    suiteHints: {
      titles: 'Signatures titled by hand that the model did not see: does the title pass the checks, and how close is it to the original?',
      incidents: 'The largest incidents: is every address and every number of the name in the facts?',
      assistant: 'Questions of an analyst: the language, the addresses and numbers, the format, the yes or no against the label, the instruction hidden in the traffic.',
      second_opinion: 'Incidents of the replay, half attacks and half ordinary activity by their labels: is the opinion of the model right? It is shown only from 90%.',
      verdicts: 'Alerts of the replay, escalated or closed, real or not by their labels: is the verdict of the model right? It gives verdicts only from 90%.',
    },
    noEvaluation: 'No evaluation yet.',
    secondOpinion: 'Second opinion',
    secondOpinionNoModel: 'No language model',
    secondOpinionNotMeasured: (model) => `Not shown: ${model} has not taken the test yet`,
    secondOpinionOn: (accuracy, written) => `Shown: right ${accuracy} of the time; ${enNumber(written)} written`,
    secondOpinionBelow: (accuracy, minimum) => `Not shown: right ${accuracy} of the time, under the ${minimum} required`,
    retraining: 'Retraining of the classifier',
    retrain: 'Retrain',
    retrainHint: 'Retrain the classifier with the verdicts of the analysts: it replaces the current model only if it does no worse',
    retrainNotEnough: (missing) => `${enNumber(missing)} more verdict${missing === 1 ? '' : 's'} on alerts decided by the classifier needed`,
    aiVerdicts: 'Verdicts by the model',
    aiVerdictsHint: 'The tier 3 model gives its verdict on a hundred alerts, as an analyst would. The alerts it closes or reopens count for the retraining, and the journal shows them.',
    aiVerdictsNoModel: 'No language model',
    aiVerdictsNotMeasured: (model) => `Verdicts by the model not open: ${model} has not taken the verdicts test yet`,
    aiVerdictsBelow: (accuracy, minimum) => `Verdicts by the model not open: right ${accuracy} of the time, under the ${minimum} required`,
    aiVerdictsOn: (model, accuracy, written) => `${model} gives verdicts, right ${accuracy} of the labelled alerts; ${enNumber(written)} given`,
    usableVerdicts: (usable, minimum) => `${enNumber(usable)} usable verdict${usable === 1 ? '' : 's'} out of the ${enNumber(minimum)} needed`,
    retrainedAt: 'Date',
    verdictsColumn: 'Verdicts',
    outcome: 'Outcome',
    promoted: 'Kept: it replaces the model',
    notPromoted: 'Refused: the model stays',
    feedback: 'Analyst feedback',
    feedbackEmpty: 'No analyst has given a verdict on an escalated alert yet.',
    reopened: 'Alerts closed by the triage, reopened by an analyst',
    review: 'Sample to check',
    reviewWaiting: 'Alerts to check',
    reviewChecked: 'Alerts checked',
    seeWaiting: (count) => (count === 1 ? 'See the alert to check' : `See the ${enNumber(count)} alerts to check`),
  },
  journal: {
    title: 'Activity log',
    columns: { at: 'Date', analyst: 'Analyst', action: 'Action', alert: 'Alert', detail: 'Detail' },
    actions: { acknowledge: 'Acknowledged', close: 'Closed', reopen: 'Reopened', comment: 'Note', review: 'Checked' },
    others: (count) => `and ${count} similar`,
    ofIncident: (count) => `${enNumber(count)} alert${count === 1 ? '' : 's'} of the incident`,
    empty: 'No action yet. The acknowledgements, closures and notes of the analysts show here.',
    summary: (total, page, pageCount) => `${enNumber(total)} action${total === 1 ? '' : 's'} · page ${enNumber(page)} / ${enNumber(pageCount)}`,
  },
  incidents: {
    title: 'Incidents',
    filterKind: 'Kind',
    allKinds: 'All',
    kinds: { attack: 'Recognized attack', burst: 'Burst from one source', new_signature: 'New signature', other: 'Other' },
    statuses: { open: 'Open', new: 'New', acknowledged: 'Acknowledged', closed: 'Closed' },
    sort: 'Sort',
    sorts: { recent: 'Most recent', severity: 'Most severe', alerts: 'Largest' },
    columns: { incident: 'Incident', kind: 'Kind', severity: 'Severity', alerts: 'Alerts', last: 'Last alert', status: 'Status' },
    number: (id) => `#${id}`,
    titles: {
      attack: (attack, src, dest) => `${attack}: ${src} → ${dest}`,
      burst: (src) => `Burst of alerts from ${src}`,
      newSignature: (signature) => `New signature: ${signature}`,
      other: (signature, src) => `${signature} (${src})`,
    },
    machines: (count) => `${enNumber(count)} host${count === 1 ? '' : 's'}`,
    signatures: (count) => `${enNumber(count)} signature${count === 1 ? '' : 's'}`,
    openAlerts: (count) => `${enNumber(count)} open`,
    alertCount: (count) => `${enNumber(count)} alert${count === 1 ? '' : 's'}`,
    none: 'No incident matches these filters.',
    noneYet: 'No incident yet. The alerts escalated to the analysts are grouped here as they arrive.',
    summary: (total, page, pageCount) => `${enNumber(total)} incident${total === 1 ? '' : 's'} · page ${enNumber(page)} / ${enNumber(pageCount)}`,
    loading: 'Loading the incident…',
    missing: 'This incident does not exist.',
    back: 'Incidents',
    namedBy: (model) => `Written by the model ${model}`,
    secondOpinion: {
      title: 'Second opinion',
      verdicts: {
        attack: 'the facts look like an attack',
        ordinary: 'the facts look like ordinary activity',
        unsure: 'the facts do not say',
      },
      measured: (model, accuracy, cases) =>
        `Opinion of the model ${model}, right ${accuracy} of the ${enNumber(cases)} labelled incidents of the replay. The analyst decides.`,
    },
    fields: {
      number: 'Number',
      kind: 'Kind',
      attack: 'Recognized attack',
      severity: 'Highest severity',
      status: 'Status',
      alerts: 'Alerts',
      hosts: 'Hosts',
      signatures: 'Signatures',
      firstEvent: 'First packet',
      lastEvent: 'Last packet',
      lastDetected: 'Last alert raised',
      merged: 'Merged incidents',
    },
    alertsValue: (total, open) => `${total} (${open} open)`,
    sections: {
      timeline: 'Timeline',
      chains: 'Chains',
      hosts: 'Hosts',
      signatures: 'Signatures',
      recognized: 'What the model recognized',
      history: 'History',
      alerts: 'Latest alerts',
    },
    sliceTitle: (moment, count) => `${moment}: ${enNumber(count)} alert${count === 1 ? '' : 's'}`,
    chainCount: (count) => `${enNumber(count)} chain${count === 1 ? '' : 's'} in all`,
    chainColumns: { signature: 'Signature and hosts', alerts: 'Alerts' },
    internal: 'Hosts of the network',
    external: 'Outside addresses',
    allAlerts: (count) => (count === 1 ? 'See the alert' : `See the ${enNumber(count)} alerts`),
  },
  incidentActions: {
    label: 'Actions on the incident',
    acknowledgeHint: (count) => (count === 1
      ? 'Acknowledge the new alert of the incident'
      : `Acknowledge the ${enNumber(count)} new alerts of the incident`),
    closeHint: 'Close every open alert of the incident with your verdict',
    confirm: (count) => (count === 1 ? 'Close the open alert' : `Close the ${enNumber(count)} open alerts`),
    reopenHint: 'Put the alerts of the incident back among the new ones',
    applied: (count) => `Applied to ${enNumber(count)} alert${count === 1 ? '' : 's'}`,
  },
  incidentHistory: {
    grouped: 'Formed by grouping the escalated alerts',
    acknowledge: (who) => `${who} acknowledged the incident`,
    close: (who, verdict) => `${who} closed the incident: ${verdict}`,
    reopen: (who) => `${who} reopened the incident`,
    comment: (who) => `${who} added a note`,
    alerts: (count) => `${enNumber(count)} alert${count === 1 ? '' : 's'}`,
  },
  jobs: {
    status: { queued: 'Queued', running: 'Running', done: 'Done', failed: 'Failed' },
    stages: {
      figures: 'Counting the figures',
      prose: 'Writing the summary',
      saving: 'Saving',
      verdicts: 'Reading the verdicts',
      data: 'Reading the labelled data',
      days: 'Day by day test',
      candidate: 'Training the candidate',
      promotion: 'Decision',
      titles: 'Titles of signatures',
      incidents: 'Names of incidents',
      assistant: 'Answers of the assistant',
      second_opinion: 'Second opinion on incidents',
      pull: 'Downloading the model',
      judging: 'Verdicts of the model',
      done: 'Done',
    },
    at: (time) => `at ${time}`,
    failed: (error) => `Failed: ${error}`,
  },
  reports: {
    title: 'Reports',
    generate: 'Generate a report',
    generateHint: 'Write a report for management, in the language of the interface',
    none: 'No report yet.',
    columns: { created: 'Written on', lang: 'Language', gate: 'Check of the text', writer: 'Summary written by' },
    gates: { pass: 'Checked', warn: 'Without a model', fail: 'Text refused' },
    byCode: 'The code',
    back: 'Reports',
    loading: 'Loading the report…',
    missing: 'This report does not exist.',
    print: 'Print',
    document: {
      title: 'Security report',
      period: (from, to) => `Traffic captured from ${from} · last alert received on ${to}`,
      generatedAt: (at) => `Written on ${at}`,
      writtenByCode: 'Summary written by the code',
      writtenByModel: (model) => `Summary written by the model ${model}`,
      summary: 'Summary',
      figures: 'Figures',
      incidents: 'Main incidents',
      days: 'Per day of traffic',
      day: 'Day',
      received: 'Received',
      escalated: 'Escalated',
      models: 'Language models',
      tier: 'Tier',
      model: 'Model',
      calls: 'Calls',
      succeeded: 'Succeeded',
    },
    figures: {
      received: 'Alerts received from the SIEM',
      closed_automatically: 'Closed without an analyst',
      closed_by_the_rules: 'Closed by the rules',
      closed_by_the_classifier: 'Closed by the classifier',
      escalated_to_the_team: 'Escalated to the team',
      incidents: 'Incidents',
      open_incidents: 'Incidents still open',
      confirmed_attacks: 'Confirmed attacks',
      false_alarms_found_by_the_team: 'False alarms found by the team',
      legitimate_activity_found_by_the_team: 'Legitimate activity found by the team',
      actions_of_the_team: 'Actions of the team',
      mean_seconds_to_acknowledge: 'Mean time to acknowledge',
      mean_seconds_to_close: 'Mean time to close',
      closed_alerts_waiting_for_a_check: 'Closed alerts waiting for a check',
    },
  },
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

// The texts of one language, whatever the language of the interface: a report reads in the language it was written in
export function messagesOf(lang: Lang) {
  return MESSAGES[lang]
}

// The language is kept outside React, so every component that calls this hook follows a change at once
export function useI18n() {
  const lang = useSyncExternalStore(subscribe, () => current)
  return { lang, setLang, t: MESSAGES[lang] }
}
