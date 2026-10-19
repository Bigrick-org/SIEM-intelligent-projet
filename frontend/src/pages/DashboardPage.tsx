import { useQuery } from '@tanstack/react-query'
import {
  IconAlertOctagon,
  IconArrowRight,
  IconBellRinging,
  IconBriefcase,
  IconClockCheck,
  IconInbox,
  IconLoader2,
  IconServerOff,
  IconShieldCheck,
} from '@tabler/icons-react'
import type { CSSProperties, ReactNode } from 'react'
import {
  INCIDENT_KINDS,
  KIND_TONES,
  LEVEL_TONES,
  SEVERITIES,
  THREAT_LEVELS,
  TONES,
  VERDICTS,
  VERDICT_TONES,
  type ThreatLevel,
} from '../alertValues.ts'
import { countOf, fetchDashboard, type Dashboard } from '../api.ts'
import { ATTACK_TECHNIQUES, TACTICS, tacticOf } from '../attackTactics.ts'
import {
  Bead,
  BarList,
  ColumnChart,
  Donut,
  HourChart,
  Legend,
  LineChart,
  ShareBar,
  SplitBar,
  type HourColumn,
} from '../components/charts.tsx'
import { KpiCard } from '../components/KpiCard.tsx'
import { Empty, Facts, PageMessage, Section } from '../components/Panels.tsx'
import { attackName, formatDuration, formatNumber, formatShare } from '../format.ts'
import { useI18n, type Lang, type Messages } from '../i18n.ts'
import { incidentTitle } from '../incidentText.ts'
import { useMediaQuery } from '../useMediaQuery.ts'
import { incidentHref, incidentsHref } from './index.ts'

const REFRESH_MS = 15000
const HOUR = 3600 * 1000
// What an alert closed without an analyst spares the team: a minute to read it and see it is noise. An estimate,
// said in the tooltip of the figure.
const MINUTES_PER_ALERT = 1
const WORKING_HOURS_PER_DAY = 8
// The time to take an alert in hand that the team aims at
const ACKNOWLEDGE_TARGET_SECONDS = 15 * 60
// How many entries a list of a card shows at most, and the table of the attacks
const LIST_LENGTH = 6
const TABLE_LENGTH = 8
// Narrower than this, the days under the charts of the hours are written by their weekday alone
const NARROW_SCREEN = '(max-width: 640px)'

// What became of the alerts, in the order of the triage: closed by the rules, closed by the model, escalated because
// the model recognized an attack, escalated for a reason to look anyway (a burst, a new signature). The same four
// colours in the key figures, the charts of the hours and the ring of the outcomes.
type Outcome = 'rules' | 'model' | 'attack' | 'unusual'

const OUTCOMES: Outcome[] = ['rules', 'model', 'attack', 'unusual']
const ESCALATED: Outcome[] = ['attack', 'unusual']

const OUTCOME_TONES: Record<Outcome, string> = {
  rules: TONES.rules,
  model: TONES.model,
  attack: TONES.escalated,
  unusual: TONES.lookAnyway,
}

interface Hour {
  // The day (its weekday alone on a narrow screen) and the hour, in the time zone of the browser
  day: string
  // The day as the chart of the days names it
  date: string
  time: string
  counts: Record<Outcome, number>
}

// Every hour of the traffic, from the first to the last, the quiet hours (nights) included
function hoursOf(timeline: Dashboard['timeline'], lang: Lang, narrow: boolean) {
  const locale = lang === 'fr' ? 'fr-CA' : 'en-CA'
  const dayFormat = new Intl.DateTimeFormat(locale, narrow ? { weekday: 'short' } : { weekday: 'short', day: 'numeric', month: 'short' })
  const dateFormat = new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric' })
  const timeFormat = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  const byHour = new Map(timeline.map((entry) => [entry.hour, entry]))
  const hours: Hour[] = []
  if (!timeline.length) return hours
  const first = Date.parse(`${timeline[0].hour}:00:00Z`)
  const last = Date.parse(`${timeline[timeline.length - 1].hour}:00:00Z`)
  for (let moment = first; moment <= last; moment += HOUR) {
    const date = new Date(moment)
    const entry = byHour.get(date.toISOString().slice(0, 13))
    hours.push({
      day: dayFormat.format(date),
      date: dateFormat.format(date),
      time: timeFormat.format(date),
      counts: {
        rules: entry?.rules ?? 0,
        model: entry?.model ?? 0,
        attack: entry?.attack ?? 0,
        unusual: (entry?.escalated ?? 0) - (entry?.attack ?? 0),
      },
    })
  }
  return hours
}

// The name of each day under the first of its hours
function axisOf(hours: Hour[]) {
  return hours.flatMap((hour, index) => (index === 0 || hour.day !== hours[index - 1].day ? [{ index, label: hour.day }] : []))
}

// The tooltip of an hour: when, how many alerts, then each outcome shown that the hour holds
function hourTitle(hour: Hour, shown: Outcome[], lang: Lang, t: Messages) {
  const total = shown.reduce((sum, outcome) => sum + hour.counts[outcome], 0)
  const lines = shown.filter((outcome) => hour.counts[outcome]).map(
    (outcome) => `${t.dashboard.outcomes[outcome]}${t.filterSeparator}${formatNumber(hour.counts[outcome], lang)}`,
  )
  return [t.dashboard.hourTitle(`${hour.day} ${hour.time}`, formatNumber(total, lang)), ...lines].join('\n')
}

// The days of the traffic, each with the alerts it received and those the triage closed
function daysOf(hours: Hour[]) {
  const days = new Map<string, { received: number; closed: number }>()
  for (const hour of hours) {
    const day = days.get(hour.date) ?? { received: 0, closed: 0 }
    day.received += OUTCOMES.reduce((sum, outcome) => sum + hour.counts[outcome], 0)
    day.closed += hour.counts.rules + hour.counts.model
    days.set(hour.date, day)
  }
  return [...days].filter(([, day]) => day.received > 0).map(([date, day]) => ({ date, ...day }))
}

// The threat level, from the incidents still open: an attack the classifier recognized, at its severity; else open
// incidents of some weight; else low
function threatLevel(incidents: Dashboard['incidents']): ThreatLevel {
  const attacks = incidents.open_attacks_by_severity
  const open = incidents.open_by_severity
  if (attacks.critical) return 'critical'
  if (attacks.high) return 'high'
  if (attacks.medium || attacks.low || open.critical || open.high) return 'medium'
  return 'low'
}

// The state of the connector, as backend/stream.py writes it ("unreachable: ..." carries the error)
function siemState(state: string): 'connected' | 'starting' | 'disabled' | 'unreachable' {
  if (state === 'connected' || state === 'starting' || state === 'disabled') return state
  return 'unreachable'
}

const SIEM_TONES = {
  connected: 'var(--severity-low)',
  starting: 'var(--severity-medium)',
  disabled: 'var(--status-closed)',
  unreachable: 'var(--severity-critical)',
}

// The share of the calls to the language models that succeeded, as a bead: most of them, about half, few
function callsTone(ok: number, calls: number) {
  if (!calls) return 'var(--status-closed)'
  const share = ok / calls
  return share >= 0.9 ? 'var(--severity-low)' : share >= 0.5 ? 'var(--severity-medium)' : 'var(--severity-critical)'
}

// A card of the dashboard. Every one is made the same way: its title in its bar, then its chart, its list or its
// table. A wide one takes two columns of the grid.
function Card({ title, aside, wide, children }: {
  title: string
  aside?: ReactNode
  wide?: boolean
  children: ReactNode
}) {
  return (
    <Section title={title} aside={aside} className={wide ? 'card-wide' : undefined}>
      <div className="panel-body card-body">{children}</div>
    </Section>
  )
}

// Lists side by side in a card, each under its small heading (the open incidents, the addresses)
function CardColumns({ columns }: { columns: { key: string; title: string; content: ReactNode }[] }) {
  return (
    <div className="card-columns">
      {columns.map((column) => (
        <div key={column.key} className="min-w-0">
          <div className="sub-label">{column.title}</div>
          {column.content}
        </div>
      ))}
    </div>
  )
}

// The view of the management, made like a dashboard of a spreadsheet: six key figures, then cards of one make on a
// grid, a wide one and a narrow one on each row, in the colours that mean the same thing everywhere (what the triage
// did, the severities, the kinds of incident, the tactics of ATT&CK)
export function DashboardPage() {
  const { lang, t } = useI18n()
  const query = useQuery({ queryKey: ['dashboard'], queryFn: fetchDashboard, refetchInterval: REFRESH_MS })
  const narrow = useMediaQuery(NARROW_SCREEN)
  const number = (value: number) => formatNumber(value, lang)
  const share = (fraction: number) => formatShare(fraction, lang)

  if (query.isError) return <PageMessage icon={IconServerOff}>{t.apiDown(query.error.message)}</PageMessage>
  if (query.isPending) return <PageMessage icon={IconLoader2} className="animate-spin">{t.loading}</PageMessage>

  const data = query.data
  const d = t.dashboard
  const total = data.total
  const { rules, model, escalated } = data.outcomes
  const automatic = rules + model
  // The escalated alerts in which the model recognized an attack ("~burst", "~new_signature" are the other reasons)
  const recognized = data.recognized.filter((entry) => !entry.name.startsWith('~')).reduce((sum, entry) => sum + entry.count, 0)
  const outcomes: Record<Outcome, number> = { rules, model, attack: recognized, unusual: escalated - recognized }
  const incidents = data.incidents
  const kinds = Object.values(incidents.by_kind)
  const incidentCount = kinds.reduce((sum, kind) => sum + (kind?.total ?? 0), 0)
  const openIncidents = kinds.reduce((sum, kind) => sum + (kind?.open ?? 0), 0)
  const openAttacks = incidents.by_kind.attack?.open ?? 0
  const level = threatLevel(incidents)
  const attacksBySeverity = incidents.open_attacks_by_severity
  const savedHours = (automatic * MINUTES_PER_ALERT) / 60
  // The moment the figures were counted: the durations below are as of then, until the next count
  const now = query.dataUpdatedAt
  const since = (iso: string | null) => (iso ? formatDuration((now - Date.parse(iso)) / 1000, lang) : null)
  const siem = siemState(data.system.siem)
  const models = data.system.models
  const tiers = Object.values(data.system.llm.tiers)
  const calls = tiers.reduce((sum, tier) => sum + tier.calls, 0)
  const succeeded = tiers.reduce((sum, tier) => sum + tier.ok, 0)
  const pausedUntil = Math.max(0, ...tiers.map((tier) => tier.paused_until ?? 0))
  const acknowledge = data.analysts.time_to_acknowledge
  const ackTone = acknowledge === null
    ? 'var(--status-closed)'
    : acknowledge <= ACKNOWLEDGE_TARGET_SECONDS ? 'var(--severity-low)' : 'var(--severity-high)'

  // The hours of the traffic: the columns of the activity, the lines of the escalated alerts, the days
  const hours = hoursOf(data.timeline, lang, narrow)
  const axis = axisOf(hours)
  const columns: HourColumn[] = hours.map((hour, index) => ({
    key: String(index),
    title: hourTitle(hour, OUTCOMES, lang, t),
    parts: [...OUTCOMES].reverse().map((outcome) => ({ key: outcome, tone: OUTCOME_TONES[outcome], value: hour.counts[outcome] })),
  }))
  const days = daysOf(hours)

  const part = (key: string, label: string, value: number, tone: string) => ({
    key, value, tone, title: `${label}${t.filterSeparator}${number(value)} (${share(total ? value / total : 0)})`,
  })
  const outcomeParts = (shown: Outcome[]) => shown.map(
    (outcome) => part(outcome, d.outcomes[outcome], outcomes[outcome], OUTCOME_TONES[outcome]),
  )

  // The attacks recognized in the incidents, the most incidents first, and the open incidents of each tactic of
  // ATT&CK they serve
  const attacks = [...incidents.by_attack].sort((a, b) => b.incidents - a.incidents || b.alerts - a.alerts)
  const mostIncidents = Math.max(1, ...attacks.map((attack) => attack.incidents))
  const openByTactic = new Map<string, number>()
  for (const attack of attacks) {
    const tactic = tacticOf(attack.name)
    if (tactic) openByTactic.set(tactic.id, (openByTactic.get(tactic.id) ?? 0) + attack.open)
  }
  const tactics = TACTICS.filter((tactic) => openByTactic.get(tactic.id))
    .sort((a, b) => openByTactic.get(b.id)! - openByTactic.get(a.id)!)

  return (
    <div className="dashboard page-stack">
      <section className="kpi-cards" aria-label={d.kpis}>
        <KpiCard
          icon={IconAlertOctagon}
          label={d.threatLevel}
          value={d.levels[level]}
          tone={LEVEL_TONES[level]}
          bar={
            <SplitBar
              of={THREAT_LEVELS.length}
              parts={THREAT_LEVELS.slice(0, THREAT_LEVELS.indexOf(level) + 1).map(
                (step) => ({ key: step, value: 1, tone: LEVEL_TONES[step], title: d.levels[step] }),
              )}
            />
          }
        >
          {d.threatSub(attacksBySeverity.critical ?? 0, attacksBySeverity.high ?? 0)}
        </KpiCard>
        <KpiCard
          icon={IconBriefcase}
          label={d.openIncidents}
          value={number(openIncidents)}
          // Orange, so that no two icons of the row share a colour: blue is the escalated alerts'
          tone="var(--severity-high)"
          bar={
            <SplitBar
              parts={INCIDENT_KINDS.map((kind) => ({
                key: kind,
                value: incidents.by_kind[kind]?.open ?? 0,
                tone: KIND_TONES[kind],
                title: `${t.incidents.kinds[kind]}${t.filterSeparator}${number(incidents.by_kind[kind]?.open ?? 0)}`,
              }))}
            />
          }
        >
          {d.openIncidentsSub(openAttacks)}
        </KpiCard>
        <KpiCard
          icon={IconClockCheck}
          label={d.ackTime}
          value={acknowledge === null ? '–' : formatDuration(acknowledge, lang)}
          tone={TONES.handled}
          bar={<ShareBar fraction={acknowledge === null ? 0 : Math.min(1, acknowledge / ACKNOWLEDGE_TARGET_SECONDS)} tone={ackTone} />}
        >
          {acknowledge === null ? d.ackNone : d.ackTarget(formatDuration(ACKNOWLEDGE_TARGET_SECONDS, lang))}
        </KpiCard>
        <KpiCard
          icon={IconInbox}
          label={d.received}
          value={number(total)}
          tone="var(--chart-received)"
          bar={<SplitBar parts={outcomeParts(OUTCOMES)} />}
        >
          {d.receivedSub(number(data.last_hour))}
        </KpiCard>
        <KpiCard
          icon={IconShieldCheck}
          label={d.automatic}
          value={share(total ? automatic / total : 0)}
          tone={TONES.model}
          title={d.automaticHint(number(automatic), MINUTES_PER_ALERT, WORKING_HOURS_PER_DAY)}
          bar={<SplitBar parts={outcomeParts(['rules', 'model'])} of={total} />}
        >
          {d.automaticSub(Math.round(savedHours / WORKING_HOURS_PER_DAY), Math.round(savedHours))}
        </KpiCard>
        <KpiCard
          icon={IconBellRinging}
          label={d.escalated}
          value={number(escalated)}
          tone={TONES.escalated}
          bar={<SplitBar parts={outcomeParts(ESCALATED)} />}
        >
          {d.escalatedSub(incidentCount)}
        </KpiCard>
      </section>

      <div className="card-grid">
        <Card wide title={d.activity}>
          <HourChart columns={columns} axis={axis} format={number} />
          <Legend items={OUTCOMES.map((outcome) => ({ key: outcome, label: d.outcomes[outcome], tone: OUTCOME_TONES[outcome] }))} />
        </Card>

        <Card title={d.outcome}>
          <Donut parts={outcomeParts(OUTCOMES)} label={d.outcome}>
            <strong className="donut-value">{number(total)}</strong>
            <span className="donut-caption">{d.receivedCaption}</span>
          </Donut>
          <ul className="key-list">
            {OUTCOMES.map((outcome) => (
              <li key={outcome} title={outcome === 'unusual' ? d.unusualHint : undefined}>
                <span className="legend-swatch" style={{ '--fill': OUTCOME_TONES[outcome] } as CSSProperties} />
                <span className="key-label">{d.outcomes[outcome]}</span>
                <span className="key-value">{number(outcomes[outcome])}</span>
                <span className="key-share">{share(total ? outcomes[outcome] / total : 0)}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card
          wide
          title={d.openOverview}
         
          aside={
            <a className="text-link text-[0.74rem]" href={incidentsHref({ status: 'open' })}>
              {d.viewAll}
              <IconArrowRight size={13} stroke={2} className="ml-1 inline" />
            </a>
          }
        >
          {openIncidents ? (
            <CardColumns
              columns={[
                {
                  key: 'severity',
                  title: d.bySeverity,
                  content: (
                    <BarList
                      stacked
                      format={number}
                      bars={SEVERITIES.map((severity) => ({
                        key: severity,
                        label: t.severity[severity],
                        value: incidents.open_by_severity[severity] ?? 0,
                        tone: `var(--severity-${severity})`,
                      }))}
                    />
                  ),
                },
                {
                  key: 'kind',
                  title: d.byKind,
                  content: (
                    <BarList
                      stacked
                      format={number}
                      bars={INCIDENT_KINDS.map((kind) => ({
                        key: kind,
                        label: t.incidents.kinds[kind],
                        value: incidents.by_kind[kind]?.open ?? 0,
                        tone: KIND_TONES[kind],
                      }))}
                    />
                  ),
                },
                {
                  key: 'tactic',
                  title: d.byTactic(tactics.length, TACTICS.length),
                  content: tactics.length ? (
                    <BarList
                      stacked
                      format={number}
                      bars={tactics.map((tactic) => ({
                        key: tactic.id,
                        label: (
                          <>
                            {d.tacticNames[tactic.id]}
                            <span className="bar-code">{tactic.code}</span>
                          </>
                        ),
                        value: openByTactic.get(tactic.id)!,
                        tone: tactic.tone,
                      }))}
                    />
                  ) : (
                    <Empty>{d.noAttackOpen}</Empty>
                  ),
                },
              ]}
            />
          ) : (
            <Empty>{d.noIncidentYet}</Empty>
          )}
        </Card>

        <Card
          title={d.firstIncidents}
         
          aside={
            <a className="text-link text-[0.74rem]" href={incidentsHref({ kind: 'attack', status: 'open' })}>
              {d.viewAll}
              <IconArrowRight size={13} stroke={2} className="ml-1 inline" />
            </a>
          }
        >
          {incidents.top.length ? (
            <ul className="incident-list">
              {incidents.top.map((incident) => (
                <li key={incident.id}>
                  <a className="incident-link" href={incidentHref(incident.id)}>
                    <Bead tone={`var(--severity-${incident.severity ?? 'low'})`} />
                    <span className="min-w-0">
                      <span className="incident-link-title">{incidentTitle(incident, lang, t)}</span>
                      <span className="incident-link-sub">
                        {t.incidents.number(incident.id)}
                        {incident.attack && ` · ${attackName(incident.attack, lang)}`}
                      </span>
                    </span>
                    <span className="incident-link-value">{t.incidents.alertCount(incident.alerts)}</span>
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>{d.noAttackOpen}</Empty>
          )}
        </Card>

        <Card wide title={d.escalatedTrend}>
          <LineChart
            series={ESCALATED.map((outcome) => ({ key: outcome, tone: OUTCOME_TONES[outcome], values: hours.map((hour) => hour.counts[outcome]) }))}
            titles={hours.map((hour) => hourTitle(hour, ESCALATED, lang, t))}
            axis={axis}
            format={number}
          />
          <Legend items={ESCALATED.map((outcome) => ({ key: outcome, label: d.outcomes[outcome], tone: OUTCOME_TONES[outcome] }))} />
        </Card>

        <Card title={d.byDay}>
          <ColumnChart
            top={1}
            format={share}
            columns={days.map((day) => ({
              key: day.date,
              label: day.date,
              value: day.closed / day.received,
              display: share(day.closed / day.received),
              tone: TONES.model,
              title: d.dayTitle(day.date, share(day.closed / day.received), number(day.received)),
            }))}
          />
        </Card>

        <Card wide title={d.attacks}>
          {attacks.length ? (
            <table className="mini-table attack-table">
              <thead>
                <tr>
                  <th>{d.attackColumns.attack}</th>
                  <th className="attack-tactic">{d.attackColumns.tactic}</th>
                  <th>{d.attackColumns.incidents}</th>
                  <th className="text-right">{d.attackColumns.alerts}</th>
                </tr>
              </thead>
              <tbody>
                {attacks.slice(0, TABLE_LENGTH).map((attack) => {
                  const tactic = tacticOf(attack.name)
                  return (
                    <tr key={attack.name}>
                      <td>
                        {attackName(attack.name, lang)}
                        <span className="bar-code">{ATTACK_TECHNIQUES[attack.name]?.technique}</span>
                      </td>
                      <td className="attack-tactic">
                        {tactic && (
                          <span className="state">
                            <Bead tone={tactic.tone} />
                            {d.tacticNames[tactic.id]}
                          </span>
                        )}
                      </td>
                      <td>
                        <span className="cell-bar" title={d.openOf(attack.open)}>
                          <span className="bar-track">
                            <span
                              className="bar-fill"
                              style={{ '--fill': tactic?.tone ?? TONES.escalated, width: `max(3px, ${(attack.incidents / mostIncidents) * 100}%)` } as CSSProperties}
                            />
                          </span>
                          <span className="cell-bar-value">{number(attack.incidents)}</span>
                        </span>
                      </td>
                      <td className="text-right mono">{number(attack.alerts)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          ) : (
            <Empty>{d.nothingRecognized}</Empty>
          )}
        </Card>

        <Card title={d.response}>
          {data.analysts.handled ? (
            <>
              <Facts
                facts={[
                  { label: d.handled, value: number(data.analysts.handled), mono: true },
                  { label: d.resolved, value: number(data.analysts.resolved), mono: true },
                  {
                    label: d.timeToResolve,
                    value: data.analysts.time_to_resolve === null ? '–' : formatDuration(data.analysts.time_to_resolve, lang),
                    mono: true,
                  },
                  {
                    label: d.oldestWaiting,
                    value: since(data.analysts.oldest_waiting) ? d.ago(since(data.analysts.oldest_waiting)!) : '–',
                  },
                ]}
              />
              <div className="sub-label">{d.verdicts}</div>
              <BarList
                stacked
                format={number}
                bars={VERDICTS.map((verdict) => ({
                  key: verdict,
                  label: t.verdicts[verdict],
                  value: countOf(data.analysts.verdicts, verdict),
                  tone: VERDICT_TONES[verdict],
                }))}
              />
            </>
          ) : (
            <Empty>{d.noAnalystYet}</Empty>
          )}
        </Card>

        <Card wide title={d.hosts}>
          {data.internal_hosts.length || data.external_hosts.length ? (
            <CardColumns
              columns={[
                {
                  key: 'internal',
                  title: d.internal,
                  content: (
                    <BarList
                      stacked
                      format={number}
                      bars={data.internal_hosts.slice(0, LIST_LENGTH).map((host) => ({
                        key: host.name, label: host.name, value: host.count, tone: TONES.escalated, mono: true,
                      }))}
                    />
                  ),
                },
                {
                  key: 'external',
                  title: d.external,
                  content: (
                    <BarList
                      stacked
                      format={number}
                      bars={data.external_hosts.slice(0, LIST_LENGTH).map((host) => ({
                        key: host.name, label: host.name, value: host.count, tone: TONES.outside, mono: true,
                      }))}
                    />
                  ),
                },
              ]}
            />
          ) : (
            <Empty>{d.nothingEscalated}</Empty>
          )}
        </Card>

        <Card title={d.system}>
          <Facts
            facts={[
              {
                label: d.siem,
                value: (
                  <span className="state" title={siem === 'unreachable' ? data.system.siem : undefined}>
                    <Bead tone={SIEM_TONES[siem]} />
                    {d.siemStates[siem]}
                  </span>
                ),
              },
              { label: d.lastAlert, value: since(data.last_alert) ? d.ago(since(data.last_alert)!) : d.never },
              {
                label: d.classifier,
                value: (
                  <span className="state">
                    <Bead tone={data.system.classifier ? 'var(--severity-low)' : 'var(--severity-critical)'} />
                    {data.system.classifier ? d.classifierLoaded : d.classifierMissing}
                  </span>
                ),
              },
              ...([2, 3] as const).map((tier) => ({
                label: d.modelTier(tier),
                value: (
                  <span className="state" title={models.error ?? undefined}>
                    <Bead tone={models.available ? 'var(--severity-low)' : 'var(--status-closed)'} />
                    {models.available ? models[`tier${tier}_model`] : d.modelsUnavailable}
                  </span>
                ),
                mono: models.available,
              })),
              {
                label: d.modelCalls(data.system.llm.hours),
                value: (
                  <span className="state">
                    <Bead tone={pausedUntil ? 'var(--severity-critical)' : callsTone(succeeded, calls)} />
                    {pausedUntil
                      ? d.paused(new Date(pausedUntil * 1000).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }))
                      : calls
                        ? d.modelCallsValue(calls, share(succeeded / calls))
                        : d.noCalls}
                  </span>
                ),
              },
              {
                label: d.review,
                value: (
                  <span className="state">
                    <Bead tone={data.review.waiting ? 'var(--severity-medium)' : 'var(--severity-low)'} />
                    {d.reviewWaiting(number(data.review.waiting ?? 0))}
                  </span>
                ),
              },
            ]}
          />
        </Card>
      </div>
    </div>
  )
}
