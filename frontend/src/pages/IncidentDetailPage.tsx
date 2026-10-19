import { useQuery } from '@tanstack/react-query'
import { IconArrowLeft, IconArrowRight, IconBriefcase, IconLoader2, IconServerOff } from '@tabler/icons-react'
import { useEffect, useState, type CSSProperties, type FormEvent } from 'react'
import { ACTION_ICONS, KIND_TONES, STATUS_ICONS, TONES, VERDICT_TONES } from '../alertValues.ts'
import { useIncidentAction } from '../analyst.ts'
import { fetchAlerts, fetchIncident, type IncidentDetail, type IncidentEvent, type SecondOpinion } from '../api.ts'
import { BarList, Bead, HourChart, type HourColumn } from '../components/charts.tsx'
import { Columns } from '../components/Columns.tsx'
import { GlowButton } from '../components/GlowButton.tsx'
import { IncidentActions } from '../components/IncidentActions.tsx'
import { Empty, Facts, PageMessage, Section } from '../components/Panels.tsx'
import { attackName, formatDateTime, formatNumber, formatShare } from '../format.ts'
import { useI18n, type Lang, type Messages } from '../i18n.ts'
import { incidentSummary, incidentTitle } from '../incidentText.ts'
import { alertHref, alertsHref, incidentHref, listHref } from './index.ts'

const REFRESH_MS = 15000
// The latest alerts shown on the page; the list of the alerts has all of them
const LATEST_ALERTS = 8
// About this many times are written under the chart of the incident
const AXIS_TICKS = 5

// One column per slice of the time of the incident, with a few moments under them
function timelineColumns(incident: IncidentDetail, lang: Lang, t: Messages) {
  const { start, slice_seconds: slice, counts } = incident.timeline
  const columns: HourColumn[] = []
  const axis: { index: number; label: string }[] = []
  if (!start || !counts.length) return { columns, axis }
  const locale = lang === 'fr' ? 'fr-CA' : 'en-CA'
  const first = Date.parse(start)
  const days = (counts.length * slice) / 86400 > 1
  const tick = new Intl.DateTimeFormat(locale, days
    ? { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }
    : { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  const every = Math.max(1, Math.round(counts.length / AXIS_TICKS))
  counts.forEach((count, index) => {
    const moment = new Date(first + index * slice * 1000)
    if (index % every === 0) axis.push({ index, label: tick.format(moment) })
    columns.push({
      key: String(index),
      title: t.incidents.sliceTitle(formatDateTime(moment.toISOString()) ?? '', count),
      parts: [{ key: 'alerts', tone: KIND_TONES[incident.kind], value: count }],
    })
  })
  return { columns, axis }
}

const OPINION_TONES: Record<SecondOpinion['verdict'], string> = {
  attack: 'var(--severity-high)',
  ordinary: TONES.model,
  unsure: TONES.rules,
}

// What the tier 3 model thinks the facts look like, with how often it was right on the labelled incidents
function SecondOpinionNote({ opinion }: { opinion: SecondOpinion }) {
  const { lang, t } = useI18n()
  const o = t.incidents.secondOpinion
  const reasons = lang === 'fr' ? opinion.reasons_fr : opinion.reasons_en
  return (
    <div className="panel-body incident-summary">
      <p className="state">
        <Bead tone={OPINION_TONES[opinion.verdict]} />
        <span className="font-medium">{o.title}</span>
        {o.verdicts[opinion.verdict]}
      </p>
      {reasons.map((reason) => (
        <p key={reason}>{reason}</p>
      ))}
      <p className="panel-note">{o.measured(opinion.model, formatShare(opinion.accuracy, lang), opinion.cases)}</p>
    </div>
  )
}

// What the analysts did with the incident as a whole, and the box to add a note to it
function IncidentHistory({ incident }: { incident: IncidentDetail }) {
  const { t } = useI18n()
  const action = useIncidentAction(incident.id)
  const [note, setNote] = useState('')
  const who = (name: string) => name || t.someAnalyst

  function describe(event: IncidentEvent) {
    if (event.action === 'close') return t.incidentHistory.close(who(event.analyst), event.verdict ? t.verdicts[event.verdict] : '')
    return t.incidentHistory[event.action](who(event.analyst))
  }

  function addNote(event: FormEvent) {
    event.preventDefault()
    if (!note.trim()) return
    action.mutate({ action: 'comment', comment: note.trim() }, { onSuccess: () => setNote('') })
  }

  return (
    <Section title={t.incidents.sections.history}>
      <ol className="history">
        <li className="history-entry">
          <IconBriefcase size={16} stroke={2} className="history-icon" />
          <div className="min-w-0">
            <span className="history-text">{t.incidentHistory.grouped}</span>
            <span className="history-at">{formatDateTime(incident.first_detected)}</span>
          </div>
        </li>
        {incident.history.map((event, index) => {
          const Icon = ACTION_ICONS[event.action]
          return (
            <li key={index} className="history-entry" data-action={event.action}>
              <Icon size={16} stroke={2} className="history-icon" />
              <div className="min-w-0">
                <span className="history-text">
                  {event.verdict && <Bead tone={VERDICT_TONES[event.verdict]} />}
                  {describe(event)}
                </span>
                {event.action !== 'comment' && (
                  <span className="history-others">{t.incidentHistory.alerts(event.batch_size)}</span>
                )}
                {event.comment && <p className="history-comment">{event.comment}</p>}
                <span className="history-at">{formatDateTime(event.at)}</span>
              </div>
            </li>
          )
        })}
      </ol>
      {action.isError && <p className="chat-hint chat-failure px-4 pb-2">{t.actions.failed(action.error.message)}</p>}
      <form className="panel-footer history-form" onSubmit={addNote}>
        <input
          className="chat-input"
          value={note}
          maxLength={2000}
          placeholder={t.history.notePlaceholder}
          aria-label={t.history.notePlaceholder}
          onChange={(event) => setNote(event.target.value)}
        />
        <GlowButton type="submit" size="sm" className="toolbar-btn" disabled={!note.trim() || action.isPending}>
          {t.history.add}
        </GlowButton>
      </form>
    </Section>
  )
}

// The latest alerts of the incident, and the way to all of them in the list of the alerts
function LatestAlerts({ incident }: { incident: IncidentDetail }) {
  const { lang, t } = useI18n()
  const query = useQuery({
    queryKey: ['alerts', 'incident', incident.id],
    queryFn: () => fetchAlerts({ incident: incident.id, limit: LATEST_ALERTS, offset: 0 }),
    refetchInterval: REFRESH_MS,
  })
  return (
    <Section
      title={t.incidents.sections.alerts}
      aside={
        <a className="text-link text-[0.74rem]" href={alertsHref({ incident: incident.id })}>
          {t.incidents.allAlerts(incident.alerts)}
          <IconArrowRight size={13} stroke={2} className="ml-1 inline" />
        </a>
      }
    >
      <div className="panel-body">
        {query.data?.items.length ? (
          <div className="overflow-x-auto">
            <table className="mini-table">
              <tbody>
                {query.data.items.map((alert) => {
                  const StatusIcon = STATUS_ICONS[alert.status]
                  return (
                    <tr key={alert.id}>
                      <td className="font-mono text-[0.7rem] whitespace-nowrap text-text-secondary">{formatDateTime(alert.detected_at)}</td>
                      <td className="min-w-[12rem]">
                        <a className="row-link font-medium" href={alertHref(alert.id)} title={alert.signature}>
                          {lang === 'fr' ? alert.summary_fr : alert.summary_en}
                        </a>
                        <span className="block font-mono text-[0.68rem] text-text-tertiary">
                          {alert.src_ip ?? '–'} → {alert.dest_ip ?? '–'}:{alert.destination_port}
                        </span>
                      </td>
                      <td>
                        <span className="status" data-status={alert.status}>
                          <StatusIcon size={15} stroke={2} />
                          {t.status[alert.status]}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>{query.isPending ? t.loading : t.noAlerts}</Empty>
        )}
      </div>
    </Section>
  )
}

// One incident in full: what it is and what the medium model wrote of it, its time, its chains, its hosts, what the
// triage recognized in it, what the analysts did, its latest alerts. The buttons apply to all its alerts.
export function IncidentDetailPage({ incidentId }: { incidentId: number }) {
  const { lang, t } = useI18n()
  const query = useQuery({
    queryKey: ['incident', incidentId],
    queryFn: () => fetchIncident(incidentId),
    refetchInterval: REFRESH_MS,
    retry: false,
  })

  // An incident merged into another one leads to it
  const shown = query.data?.id
  useEffect(() => {
    if (shown !== undefined && shown !== incidentId) window.location.replace(incidentHref(shown))
  }, [shown, incidentId])

  const back = (
    <a className="glow-btn glow-btn-sm alert-back" href={listHref('incidents')}>
      <IconArrowLeft size={14} stroke={2} />
      {t.incidents.back}
    </a>
  )

  if (query.isPending) return <PageMessage icon={IconLoader2} className="animate-spin">{t.incidents.loading}</PageMessage>
  if (query.isError) {
    const missing = query.error.message.startsWith('404')
    return (
      <div className="alert-page">
        {back}
        <PageMessage icon={IconServerOff}>{missing ? t.incidents.missing : t.apiDown(query.error.message)}</PageMessage>
      </div>
    )
  }

  const incident = query.data
  const number = (value: number) => formatNumber(value, lang)
  const summary = incidentSummary(incident, lang)
  const open = incident.new_alerts + incident.acknowledged_alerts
  const StatusIcon = STATUS_ICONS[incident.status]
  const tone = { '--tone': `var(--severity-${incident.severity ?? 'low'})` } as CSSProperties
  const { columns, axis } = timelineColumns(incident, lang, t)
  const field = t.incidents.fields

  return (
    <div className="alert-page animate-slide-up">
      <div className="alert-toolbar">
        {back}
        <IncidentActions incident={incident} />
      </div>

      <Columns minWidth={540} gap={12}>
        <section className="panel">
          <div className="panel-header">
            <h2 className="panel-title min-w-0 px-1">{incidentTitle(incident, lang, t)}</h2>
          </div>
          {summary && (
            <div className="panel-body incident-summary">
              <p>{summary}</p>
              <p className="panel-note">{t.incidents.namedBy(incident.named_by ?? '')}</p>
            </div>
          )}
          {incident.second_opinion && <SecondOpinionNote opinion={incident.second_opinion} />}
          <Facts
            facts={[
              { label: field.number, value: t.incidents.number(incident.id), mono: true },
              {
                label: field.kind,
                value: (
                  <span className="state">
                    <Bead tone={KIND_TONES[incident.kind]} />
                    {t.incidents.kinds[incident.kind]}
                  </span>
                ),
              },
              { label: field.attack, value: incident.attack && attackName(incident.attack, lang) },
              {
                label: field.severity,
                value: incident.severity && (
                  <span className="severity">
                    <span className="severity-dot" style={tone} />
                    {t.severity[incident.severity]}
                  </span>
                ),
              },
              {
                label: field.status,
                value: (
                  <span className="status" data-status={incident.status}>
                    <StatusIcon size={16} stroke={2} />
                    {t.status[incident.status]}
                  </span>
                ),
              },
              { label: field.alerts, value: t.incidents.alertsValue(number(incident.alerts), number(open)), mono: true },
              { label: field.hosts, value: number(incident.host_count), mono: true },
              { label: field.signatures, value: number(incident.signature_count), mono: true },
              { label: field.firstEvent, value: formatDateTime(incident.first_event), mono: true },
              { label: field.lastEvent, value: formatDateTime(incident.last_event), mono: true },
              { label: field.lastDetected, value: formatDateTime(incident.last_detected), mono: true },
              {
                label: field.merged,
                value: incident.merged.length ? (
                  <span className="flex flex-wrap gap-x-2">
                    {incident.merged.map((id) => <span key={id}>{t.incidents.number(id)}</span>)}
                  </span>
                ) : null,
                mono: true,
              },
            ]}
          />
        </section>

        <Section title={t.incidents.sections.timeline}>
          <div className="panel-body">
            <HourChart columns={columns} axis={axis} format={number} />
          </div>
        </Section>

        <Section title={t.incidents.sections.chains} aside={<span className="panel-note">{t.incidents.chainCount(incident.chain_count)}</span>}>
          <div className="panel-body">
            <div className="overflow-x-auto">
              <table className="mini-table">
                <thead>
                  <tr>
                    <th>{t.incidents.chainColumns.signature}</th>
                    <th className="text-right">{t.incidents.chainColumns.alerts}</th>
                  </tr>
                </thead>
                <tbody>
                  {incident.chains.map((chain, index) => (
                    <tr key={index}>
                      <td title={chain.signature}>
                        <span className="block">{lang === 'fr' ? chain.title_fr : chain.title_en}</span>
                        <span className="chain-pair">
                          <span>{chain.src ?? '–'} →</span>{' '}
                          <span>
                            {chain.dest ?? '–'}
                            {chain.port !== null && `:${chain.port}`}
                          </span>
                        </span>
                      </td>
                      <td className="text-right font-mono text-[0.72rem] tabular-nums">{number(chain.alerts)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </Section>

        <Section title={t.incidents.sections.hosts}>
          <div className="panel-body space-y-4">
            {incident.internal_hosts.length > 0 && (
              <div>
                <div className="sub-label">{t.incidents.internal}</div>
                <BarList
                  format={number}
                  bars={incident.internal_hosts.map((host) => ({
                    key: host.name, label: host.name, value: host.count, tone: TONES.escalated, mono: true,
                  }))}
                />
              </div>
            )}
            {incident.external_hosts.length > 0 && (
              <div>
                <div className="sub-label">{t.incidents.external}</div>
                <BarList
                  format={number}
                  bars={incident.external_hosts.map((host) => ({
                    key: host.name, label: host.name, value: host.count, tone: TONES.outside, mono: true,
                  }))}
                />
              </div>
            )}
          </div>
        </Section>

        <Section title={t.incidents.sections.signatures}>
          <div className="panel-body">
            <BarList
              format={number}
              bars={incident.signatures.map((signature) => ({
                key: String(signature.signature_id ?? signature.signature),
                label: lang === 'fr' ? signature.title_fr : signature.title_en,
                hint: signature.signature,
                value: signature.count,
                tone: KIND_TONES[incident.kind],
              }))}
            />
          </div>
        </Section>

        {incident.recognized.length > 0 && (
          <Section title={t.incidents.sections.recognized}>
            <div className="panel-body">
              <BarList
                format={number}
                bars={incident.recognized.map((attack) => ({
                  key: attack.name, label: attackName(attack.name, lang), value: attack.count, tone: TONES.escalated,
                }))}
              />
            </div>
          </Section>
        )}

        <IncidentHistory incident={incident} />
        <LatestAlerts incident={incident} />
      </Columns>
    </div>
  )
}
