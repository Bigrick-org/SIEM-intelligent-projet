import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  IconCheck,
  IconCopy,
  IconExternalLink,
  IconLoader2,
  IconMoon,
  IconRefresh,
  IconServerOff,
  IconSun,
  type TablerIcon,
} from '@tabler/icons-react'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { TONES } from '../alertValues.ts'
import { setAnalyst, useAnalyst } from '../analyst.ts'
import {
  deleteAnthropicKey,
  fetchSettings,
  fetchSetup,
  putAnthropicKey,
  putTiers,
  type LocalProvider,
  type SettingsView,
  type SetupStatus,
  type TierChoice,
  type TierProvider,
} from '../api.ts'
import { Bead } from '../components/charts.tsx'
import { Choice } from '../components/Choice.tsx'
import { Columns } from '../components/Columns.tsx'
import { FilterChip } from '../components/FilterBar.tsx'
import { GlowButton } from '../components/GlowButton.tsx'
import { JobProgress } from '../components/JobProgress.tsx'
import { PageMessage, Section } from '../components/Panels.tsx'
import { formatDateTime, formatNumber } from '../format.ts'
import { LANGUAGES, useI18n } from '../i18n.ts'
import { useJob } from '../jobs.ts'
import { useTheme, type Theme } from '../theme.ts'

const REFRESH_MS = 30000
const SETUP_REFRESH_MS = 10000
// Read again once a job of the guide is done: what it changed shows up
const AFTER_A_JOB = ['setup', 'settings', 'triage', 'dashboard']
const TIERS = ['2', '3'] as const
type Tier = (typeof TIERS)[number]
const LOCAL: LocalProvider[] = ['lmstudio', 'ollama']
const PROVIDERS: TierProvider[] = [...LOCAL, 'anthropic']
const THEMES: { value: Theme; icon: TablerIcon }[] = [
  { value: 'light', icon: IconSun },
  { value: 'dark', icon: IconMoon },
]
// The value of the model list that opens the field where a name is typed
const OTHER = '__other__'

// The commands of the guide, run on the machine in the folder of the project (Doc/docker.md)
const COMMANDS = {
  sensor: 'docker compose run --rm suricata',
  siem: 'docker compose --profile siem up -d',
  wazuh: 'docker compose exec wazuh.manager /var/ossec/bin/wazuh-control restart',
  ollama: 'docker compose --profile ollama up -d',
  lmstudio: 'lms load qwen/qwen3.5-4b --context-length 8192 --gpu max --parallel 1',
}
const DATASET_PAGE = 'https://www.unb.ca/cic/datasets/ids-2017.html'
// The files of the dataset the labelling needs (GeneratedLabelledFlows) and the captures the sensor reads
const EXPECTED_FLOW_FILES = 8
const EXPECTED_PCAPS = 5

type StepState = 'done' | 'todo' | 'running' | 'problem'
const STEP_TONES: Record<StepState, string> = {
  done: 'var(--severity-low)',
  todo: TONES.rules,
  running: TONES.escalated,
  problem: 'var(--severity-high)',
}

// A command to run on the machine, with the key that copies it
function Command({ text }: { text: string }) {
  const { t } = useI18n()
  const [copied, setCopied] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // The clipboard may be blocked: the text can still be selected
    }
  }

  return (
    <span className="command">
      <code>{text}</code>
      <button type="button" className="text-btn" title={copied ? t.settingsPage.setup.copied : t.settingsPage.setup.copy} onClick={copy}>
        {copied ? <IconCheck size={14} stroke={2} /> : <IconCopy size={14} stroke={1.75} />}
      </button>
    </span>
  )
}

// One step of the guide: its state, what is in place or what to do, and the key or command that does it
function Step({ number, state, title, detail, action, children }: {
  number: number
  state: StepState
  title: string
  detail: ReactNode
  action?: ReactNode
  children?: ReactNode
}) {
  const { t } = useI18n()
  return (
    <li className="setup-step" data-state={state}>
      <span className="setup-step-number">{number}</span>
      <span className="setup-step-title state">
        <Bead tone={STEP_TONES[state]} />
        {title}
        <span className="font-normal text-text-tertiary">· {t.settingsPage.setup.states[state]}</span>
      </span>
      {action && <span className="setup-step-action">{action}</span>}
      <span className="setup-step-detail">{detail}</span>
      {children && <div className="setup-step-progress">{children}</div>}
    </li>
  )
}

// A short list of steps, written in i18n.ts
function Steps({ steps }: { steps: string[] }) {
  return (
    <ol className="mt-1 list-decimal space-y-0.5 pl-5">
      {steps.map((step) => (
        <li key={step}>{step}</li>
      ))}
    </ol>
  )
}

type JobHandle = ReturnType<typeof useJob>

// The guide: each piece the dashboard needs, checked by the API, and the steps it runs itself
function SetupGuide({ status, settings }: { status: SetupStatus; settings: SettingsView }) {
  const { lang, t } = useI18n()
  const s = t.settingsPage.setup
  const labelling = useJob('label', AFTER_A_JOB)
  const training = useJob('train', AFTER_A_JOB)
  const pulling = useJob('pull', AFTER_A_JOB)
  const evaluating = useJob('evaluate', AFTER_A_JOB)
  const [pullName, setPullName] = useState(status.language_models.suggested_ollama_model)
  const number = (value: number) => formatNumber(value, lang)

  const { dataset, sensor, siem, alerts, labels, classifier, language_models: models, evaluations } = status
  const datasetDone = dataset.flows_csv >= EXPECTED_FLOW_FILES && dataset.pcaps >= EXPECTED_PCAPS
  const sensorDone = sensor.days.length >= sensor.expected
  const siemDone = siem.status === 'connected'
  const alertsState: StepState = alerts.flowing ? 'done' : alerts.stored > 0 && siemDone ? 'problem' : 'todo'
  const evaluationsDone = models.available && evaluations.missing.length === 0

  const stateOf = (job: JobHandle, done: boolean): StepState => (job.running ? 'running' : done ? 'done' : 'todo')
  const button = (job: JobHandle, label: string, enabled: boolean, start = job.start) => (
    <GlowButton size="sm" disabled={!enabled || job.running || job.starting} onClick={() => start()}>
      {label}
    </GlowButton>
  )
  const progress = (job: JobHandle) =>
    job.job && (job.running || job.job.status === 'failed') ? <JobProgress job={job.job} /> : job.startError ? (
      <p className="action-error">{t.actions.failed(job.startError.message)}</p>
    ) : null

  // Which local server answers; and how a model gets to one: Ollama downloads it on request, LM Studio does it
  // in the application
  const serverStates = LOCAL.map((name) => `${t.settingsPage.providers[name]} ${t.settingsPage.localState(models.servers[name].answers).toLowerCase()}`).join(' · ')
  let modelAction: ReactNode = null
  let modelHelp: ReactNode = null
  if (!models.available) {
    if (models.servers.ollama.answers) {
      modelAction = (
        <span className="flex items-center gap-2">
          <input className="settings-input font-mono" value={pullName} onChange={(event) => setPullName(event.target.value)} />
          {button(pulling, s.languageModels.pull, pullName.trim() !== '', () => pulling.startWith(pullName.trim()))}
        </span>
      )
      modelHelp = s.languageModels.pullHint
    } else {
      modelAction = <Command text={COMMANDS.ollama} />
      modelHelp = (
        <>
          {s.languageModels.ollamaDown}
          <Steps steps={t.settingsPage.lmstudioSteps} />
        </>
      )
    }
  }

  return (
    <Section title={s.title}>
      <div className="panel-body">
        <p className="panel-note mb-3">{s.intro}</p>
        <ol className="setup-steps">
          <Step
            number={1}
            state={datasetDone ? 'done' : 'todo'}
            title={s.dataset.title}
            detail={
              <>
                {s.dataset.detail(dataset.flows_csv, dataset.pcaps, dataset.folder)}
                {!datasetDone && ` ${s.dataset.todo}`}
              </>
            }
            action={
              <a className="text-btn" href={DATASET_PAGE} target="_blank" rel="noreferrer">
                <IconExternalLink size={14} stroke={1.75} />
                {s.dataset.link}
              </a>
            }
          />
          <Step
            number={2}
            state={sensorDone ? 'done' : 'todo'}
            title={s.sensor.title}
            detail={`${s.sensor.detail(sensor.days.length, sensor.expected)}${sensorDone ? '' : ` ${s.sensor.todo}`}`}
            action={!sensorDone && <Command text={COMMANDS.sensor} />}
          />
          <Step
            number={3}
            state={siemDone ? 'done' : 'todo'}
            title={s.siem.title}
            detail={`${s.siem.detail(siem.status)}${siemDone ? '' : ` ${s.siem.todo}`}`}
            action={!siemDone && <Command text={COMMANDS.siem} />}
          />
          <Step
            number={4}
            state={alertsState}
            title={s.alerts.title}
            detail={
              alerts.stored
                ? `${s.alerts.detail(number(alerts.stored), formatDateTime(alerts.last_detected) ?? '')}${alertsState === 'problem' ? ` ${s.alerts.stalled}` : ''}`
                : s.alerts.none
            }
            action={alertsState === 'problem' && <Command text={COMMANDS.wazuh} />}
          />
          <Step
            number={5}
            state={stateOf(labelling, labels.present)}
            title={s.labels.title}
            detail={labels.present ? s.labels.detail(number(labels.alerts ?? 0)) : s.labels.todo}
            action={button(labelling, s.labels.run, dataset.flows_csv >= EXPECTED_FLOW_FILES && sensor.days.length > 0)}
          >
            {progress(labelling)}
          </Step>
          <Step
            number={6}
            state={stateOf(training, classifier.present)}
            title={s.classifier.title}
            detail={classifier.present ? s.classifier.detail(formatDateTime(classifier.trained_at) ?? '') : s.classifier.todo}
            action={button(training, s.classifier.run, labels.present)}
          >
            {progress(training)}
          </Step>
          <Step
            number={7}
            state={stateOf(pulling, models.available)}
            title={s.languageModels.title}
            detail={
              models.available ? (
                `${s.languageModels.ok(models.tier2_model ?? '–', models.tier3_model ?? '–')} ${serverStates}.`
              ) : (
                <>
                  {s.languageModels.todo(models.error ?? '')} {serverStates}. {modelHelp} {s.languageModels.claude}
                </>
              )
            }
            action={modelAction}
          >
            {progress(pulling)}
          </Step>
          <Step
            number={8}
            state={stateOf(evaluating, evaluationsDone)}
            title={s.evaluations.title}
            detail={evaluationsDone ? s.evaluations.ok : s.evaluations.missing(evaluations.missing.join(', ') || '–')}
            action={button(evaluating, s.evaluations.run, models.available && settings.anthropic !== undefined)}
          >
            {progress(evaluating)}
          </Step>
        </ol>
      </div>
    </Section>
  )
}

// What used to be the menu at the bottom of the side panel: the theme, the language, the name that signs the actions
function PreferencesSection() {
  const { lang, setLang, t } = useI18n()
  const { theme, setTheme } = useTheme()
  const analyst = useAnalyst()
  const themeLabels: Record<Theme, string> = { light: t.themeLight, dark: t.themeDark }
  return (
    <Section title={t.settings}>
      <div className="panel-body">
        <Choice
          id="settings-theme"
          title={t.theme}
          value={theme}
          options={THEMES.map(({ value, icon: Icon }) => ({
            value,
            label: (
              <>
                <Icon size={15} stroke={1.75} />
                {themeLabels[value]}
              </>
            ),
          }))}
          onChange={setTheme}
        />
        <Choice id="settings-language" title={t.language} value={lang} options={LANGUAGES} onChange={setLang} />
        <label className="more-filters-field">
          <span className="section-label block">{t.analystName}</span>
          <input
            className="settings-input"
            value={analyst}
            maxLength={60}
            autoComplete="name"
            placeholder={t.analystPlaceholder}
            onChange={(event) => setAnalyst(event.target.value)}
          />
        </label>
      </div>
    </Section>
  )
}

// The provider and model of each tier
function TierChoices({ view, onApplied }: { view: SettingsView; onApplied: (view: SettingsView) => void }) {
  const { t } = useI18n()
  const s = t.settingsPage
  const current = (): Record<Tier, TierChoice> => ({
    '2': { provider: view.tiers['2'].provider, model: view.tiers['2'].model },
    '3': { provider: view.tiers['3'].provider, model: view.tiers['3'].model },
  })
  const [draft, setDraft] = useState(current)
  const [typing, setTyping] = useState<Record<Tier, boolean>>({ '2': false, '3': false })
  // Which list of models is open, if any
  const [openList, setOpenList] = useState<string | null>(null)
  // What the API holds, when it changes under the page (another tab, the environment)
  const held = JSON.stringify(current())
  useEffect(() => setDraft(current), [held]) // eslint-disable-line react-hooks/exhaustive-deps
  const save = useMutation({ mutationFn: () => putTiers(draft), onSuccess: onApplied })
  const unchanged = JSON.stringify(draft) === held
  const claudeModels = view.anthropic.models.length ? view.anthropic.models : view.known_anthropic_models

  function choose(tier: Tier, provider: TierProvider) {
    setDraft((before) => ({ ...before, [tier]: { provider, model: provider === before[tier].provider ? before[tier].model : null } }))
    setTyping((before) => ({ ...before, [tier]: false }))
  }

  function pick(tier: Tier, value: string) {
    if (value === OTHER) {
      setTyping((before) => ({ ...before, [tier]: true }))
      setDraft((before) => ({ ...before, [tier]: { ...before[tier], model: null } }))
      return
    }
    setTyping((before) => ({ ...before, [tier]: false }))
    setDraft((before) => ({ ...before, [tier]: { ...before[tier], model: value || null } }))
  }

  return (
    <>
      {TIERS.map((tier) => {
        const choice = draft[tier]
        const models = choice.provider === 'anthropic' ? claudeModels : view.servers[choice.provider].models
        const listed = choice.model !== null && models.includes(choice.model)
        const typed = typing[tier] || (choice.model !== null && !listed)
        const held = view.tiers[tier]
        // Which model answers today, when it is not the one named: the first offered, or a fallback
        const inUse = held.in_use && held.in_use !== held.model ? held.in_use : null
        return (
          <div key={tier} className="mb-3">
            <div className="section-label">
              {t.detection.tier(Number(tier))} · {t.detection.tierRoles[tier]}
            </div>
            {/* Two lists that open like the filters of the other pages: "Fournisseur : LM Studio", "Modèle : …" */}
            <div className="flex flex-wrap items-center gap-2">
              <FilterChip
                filterKey={`tier-${tier}-provider`}
                label={s.provider}
                allLabel=""
                total={undefined}
                value={choice.provider}
                options={PROVIDERS.map((provider) => ({
                  value: provider,
                  label: s.providers[provider],
                  count: undefined,
                  disabled: provider === 'anthropic' && !view.anthropic.active,
                  title: provider === 'anthropic' && !view.anthropic.active ? s.providerClaudeHint : undefined,
                }))}
                open={openList === `tier-${tier}-provider`}
                onOpenChange={setOpenList}
                onSelect={(value) => value && choose(tier, value as TierProvider)}
                withAll={false}
                showCounts={false}
              />
              <FilterChip
                filterKey={`tier-${tier}-model`}
                label={s.modelLabel}
                allLabel={s.firstOffered}
                total={undefined}
                value={typed ? OTHER : (choice.model ?? undefined)}
                options={[...models.map((model) => ({ value: model, label: model, count: undefined })), { value: OTHER, label: s.other, count: undefined }]}
                open={openList === `tier-${tier}-model`}
                onOpenChange={setOpenList}
                onSelect={(value) => pick(tier, value ?? '')}
                showCounts={false}
              />
              {inUse && <span className="text-[0.74rem] text-text-tertiary">{s.inUse(inUse)}</span>}
            </div>
            {typed && (
              <input
                className="settings-input font-mono mt-2"
                value={choice.model ?? ''}
                placeholder={s.otherHint}
                autoComplete="off"
                onChange={(event) => setDraft((before) => ({ ...before, [tier]: { ...before[tier], model: event.target.value || null } }))}
              />
            )}
          </div>
        )
      })}
      <GlowButton size="sm" type="button" disabled={unchanged || save.isPending} onClick={() => save.mutate()}>
        {s.save}
      </GlowButton>
      {save.error && <p className="action-error mt-3">{t.actions.failed(save.error.message)}</p>}
    </>
  )
}

// The key of the Claude API: typed once, never shown again; the page only says whether the API accepts it
function ClaudeKey({ view, onApplied }: { view: SettingsView; onApplied: (view: SettingsView) => void }) {
  const { t } = useI18n()
  const s = t.settingsPage
  const [key, setKey] = useState('')
  const save = useMutation({
    mutationFn: (value: string) => putAnthropicKey(value),
    onSuccess: (applied) => {
      setKey('')
      onApplied(applied)
    },
  })
  const remove = useMutation({ mutationFn: deleteAnthropicKey, onSuccess: onApplied })
  const a = view.anthropic
  const state = !a.configured ? s.keyNone : a.active ? s.keyActive(a.models.length) : s.keyRefused(a.error ?? '')
  const tone = !a.configured ? TONES.rules : a.active ? 'var(--severity-low)' : 'var(--severity-high)'
  const error = save.error ?? remove.error

  function submit(event: FormEvent) {
    event.preventDefault()
    if (key.trim()) save.mutate(key)
  }

  return (
    <form onSubmit={submit}>
      <p className="state mb-2 text-[0.8rem]">
        <Bead tone={tone} />
        {state}
        {a.source && <span className="text-text-tertiary">· {s.keySource.toLowerCase()} {s.sources[a.source]}</span>}
      </p>
      <label className="more-filters-field">
        <span className="section-label block">{s.keyLabel}</span>
        <input
          type="password"
          autoComplete="off"
          className="settings-input font-mono"
          value={key}
          placeholder={a.configured ? s.keyReplacePlaceholder : s.keyPlaceholder}
          onChange={(event) => setKey(event.target.value)}
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <GlowButton size="sm" type="submit" disabled={!key.trim() || save.isPending}>
          {s.keySave}
        </GlowButton>
        {a.source === 'page' && (
          <GlowButton size="sm" type="button" disabled={remove.isPending} onClick={() => remove.mutate()}>
            {s.keyRemove}
          </GlowButton>
        )}
      </div>
      {error && <p className="action-error mt-3">{t.actions.failed(error.message)}</p>}
      <p className="panel-note mt-3">{s.keyNote}</p>
      <div className="panel-note mt-2">
        <Steps steps={s.claudeSteps} />
      </div>
    </form>
  )
}

// The language models: each local server and its models, then the provider and model of each tier
function ModelsSection({ view, onApplied }: { view: SettingsView; onApplied: (view: SettingsView) => void }) {
  const { t } = useI18n()
  const s = t.settingsPage
  const refresh = useMutation({ mutationFn: () => fetchSettings(true), onSuccess: onApplied })
  return (
    <Section
      title={s.models}
      aside={
        <GlowButton size="sm" className="toolbar-btn" disabled={refresh.isPending} onClick={() => refresh.mutate()}>
          <IconRefresh size={14} stroke={2} />
          {s.refresh}
        </GlowButton>
      }
    >
      <div className="panel-body">
        {/* Each local server: whether it answers, its address, and the models it offers */}
        <div className="servers">
          {LOCAL.map((name) => {
            const server = view.servers[name]
            return (
              <div key={name} className="server">
                <span className="server-name">{s.providers[name]}</span>
                <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="state whitespace-nowrap">
                    <Bead tone={server.available ? 'var(--severity-low)' : TONES.rules} />
                    {s.localState(server.available)}
                  </span>
                  <span className="server-url">{server.url}</span>
                </span>
                {server.models.length > 0 && (
                  <span className="chips">
                    {server.models.map((model) => (
                      <span key={model} className="chip">
                        {model}
                      </span>
                    ))}
                  </span>
                )}
              </div>
            )
          })}
        </div>
        <div className="groove-line my-4" />
        <TierChoices view={view} onApplied={onApplied} />
        <div className="groove-line my-4" />
        <div className="section-label">{s.howTo}</div>
        <div className="panel-note px-2">
          <p className="mb-2">{s.openWeights}</p>
          <p className="font-semibold text-text-secondary">{s.providers.lmstudio}</p>
          <Steps steps={s.lmstudioSteps} />
          <p className="mt-2 font-semibold text-text-secondary">{s.providers.ollama}</p>
          <Steps steps={s.ollamaSteps} />
        </div>
      </div>
    </Section>
  )
}

// The key of the Claude API, in a panel of its own
function ClaudeSection({ view, onApplied }: { view: SettingsView; onApplied: (view: SettingsView) => void }) {
  const { t } = useI18n()
  return (
    <Section title={t.settingsPage.claudeApi}>
      <div className="panel-body">
        <ClaudeKey view={view} onApplied={onApplied} />
      </div>
    </Section>
  )
}

// The settings: the language models, the preferences of the analyst, the key of the Claude API (backend/settings.py),
// and the setup guide at the foot of the page
export function SettingsPage() {
  const { t } = useI18n()
  const client = useQueryClient()
  const query = useQuery({ queryKey: ['settings'], queryFn: () => fetchSettings(), refetchInterval: REFRESH_MS })
  const setup = useQuery({ queryKey: ['setup'], queryFn: fetchSetup, refetchInterval: SETUP_REFRESH_MS })

  // A change applies at once: the page shows what the API now holds, and the pages that show the models read again
  function applied(view: SettingsView) {
    client.setQueryData(['settings'], view)
    for (const key of ['setup', 'triage', 'assistant', 'dashboard']) client.invalidateQueries({ queryKey: [key] })
  }

  if (query.isPending) return <PageMessage icon={IconLoader2}>{t.settingsPage.loading}</PageMessage>
  if (query.isError) return <PageMessage icon={IconServerOff}>{t.apiDown(query.error.message)}</PageMessage>
  return (
    <div className="flex flex-col gap-3 animate-slide-up">
      <Columns minWidth={440} gap={12}>
        <ModelsSection view={query.data} onApplied={applied} />
        <PreferencesSection />
        <ClaudeSection view={query.data} onApplied={applied} />
      </Columns>
      {setup.data && <SetupGuide status={setup.data} settings={query.data} />}
    </div>
  )
}
