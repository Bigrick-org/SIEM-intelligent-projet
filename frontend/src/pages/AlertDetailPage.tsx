import { useQuery } from '@tanstack/react-query'
import { IconArrowLeft, IconLoader2, IconServerOff } from '@tabler/icons-react'
import { useState, type CSSProperties } from 'react'
import { STATUS_ICONS, VERDICT_TONES } from '../alertValues.ts'
import { fetchAlert } from '../api.ts'
import { AlertActions } from '../components/AlertActions.tsx'
import { AlertChat } from '../components/AlertChat.tsx'
import { AlertHistory } from '../components/AlertHistory.tsx'
import { Bead } from '../components/charts.tsx'
import { Columns } from '../components/Columns.tsx'
import { Facts, PageMessage, Section } from '../components/Panels.tsx'
import { attackName, formatDateTime } from '../format.ts'
import { useI18n, type DetailField } from '../i18n.ts'
import { incidentTitle } from '../incidentText.ts'
import { triageReason } from '../triageReasons.ts'
import { incidentHref, incidentOf, listHref, previousAddress } from './index.ts'

type Json = Record<string, unknown>

// The fields of a Suricata record that are not an application protocol
const NOT_APPLICATION = new Set(['alert', 'flow', 'metadata', 'files', 'packet_info', 'stream'])

// A value of the record as text: lists joined, nothing for an empty value
function text(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null
  if (Array.isArray(value)) return value.map((item) => text(item)).filter(Boolean).join(', ') || null
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

// The fields of an object, nested ones as "a.b": [name, value]
function flatten(object: Json, prefix = ''): [string, string][] {
  return Object.entries(object).flatMap(([key, value]) => {
    const name = prefix ? `${prefix}.${key}` : key
    if (value && typeof value === 'object' && !Array.isArray(value)) return flatten(value as Json, name)
    if (Array.isArray(value) && value.some((item) => item && typeof item === 'object')) {
      return value.flatMap((item, index) => (item && typeof item === 'object' ? flatten(item as Json, `${name}[${index}]`) : []))
    }
    const shown = text(value)
    return shown === null ? [] : [[name, shown]]
  })
}

function Meter({ value }: { value: number }) {
  const { t } = useI18n()
  const percent = Math.round(value * 100)
  const mix = Math.min(100, Math.max(0, (percent - 50) * 2))
  return (
    <span className="flex items-center gap-2">
      <span className="meter">
        <span style={{ width: `${percent}%`, '--mix': `${mix}%` } as CSSProperties} />
      </span>
      <span className="font-mono text-[0.74rem] font-semibold tabular-nums">{t.percent(percent)}</span>
    </span>
  )
}

// One alert in full: what it says, the decision of the triage and why, the traffic, the rule, and the assistant
export function AlertDetailPage({ alertId }: { alertId: number }) {
  const { lang, t } = useI18n()
  const query = useQuery({ queryKey: ['alert', alertId], queryFn: () => fetchAlert(alertId), retry: false })
  // Opened from the page of an incident, the key goes back to it; otherwise to the list, with its filters
  const [fromIncident] = useState(() => incidentOf(previousAddress()))

  // Back: a key of its own above the sections, level with the logo of the menu
  const back = (
    <a className="glow-btn glow-btn-sm alert-back" href={fromIncident !== null ? incidentHref(fromIncident) : listHref('alerts')}>
      <IconArrowLeft size={14} stroke={2} />
      {fromIncident !== null ? t.incidents.number(fromIncident) : t.backToAlerts}
    </a>
  )

  if (query.isPending) {
    return <PageMessage icon={IconLoader2} className="animate-spin">{t.loadingAlert}</PageMessage>
  }
  if (query.isError) {
    const missing = query.error.message.startsWith('404')
    return (
      <div className="alert-page">
        {back}
        <PageMessage icon={IconServerOff}>{missing ? t.alertMissing : t.apiDown(query.error.message)}</PageMessage>
      </div>
    )
  }

  const alert = query.data
  const field = (name: DetailField) => t.fields[name]
  const title = lang === 'fr' ? alert.summary_fr : alert.summary_en
  const data = (alert.siem?.data ?? {}) as Json
  const flow = (data.flow ?? {}) as Json
  const rule = (data.alert ?? {}) as Json
  const metadata = (rule.metadata ?? {}) as Json
  const features = alert.features ?? {}
  const siemRule = alert.siem?.rule
  const StatusIcon = STATUS_ICONS[alert.status]
  const tone = { '--tone': `var(--severity-${alert.severity})` } as CSSProperties
  const endpoint = (ip: string | null, port: number | null) => (ip ? (port ? `${ip}:${port}` : ip) : null)
  const pair = (a: unknown, b: unknown) => (text(a) !== null || text(b) !== null ? `${text(a) ?? '–'} / ${text(b) ?? '–'}` : null)
  // ET Open writes its dates as 2019_05_28
  const ruleDate = (value: unknown) => text(value)?.replaceAll('_', '-') ?? null
  const applications = Object.entries(data).filter(
    ([name, value]) => value && typeof value === 'object' && !Array.isArray(value) && !NOT_APPLICATION.has(name),
  )
  const files = Array.isArray(data.files) ? (data.files as Json[]) : []

  return (
    <div className="alert-page animate-slide-up">
      <div className="alert-toolbar">
        {back}
        <AlertActions alert={alert} />
      </div>

      <Columns minWidth={540} gap={12}>
        <section className="panel">
          <div className="panel-header">
            <h2 className="panel-title min-w-0 px-1">{title}</h2>
          </div>
          <Facts
            facts={[
              { label: field('signature'), value: alert.signature },
              {
                label: field('severity'),
                value: (
                  <span className="severity">
                    <span className="severity-dot" style={tone} />
                    {t.severity[alert.severity]}
                  </span>
                ),
              },
              {
                label: field('status'),
                value: (
                  <span className="status" data-status={alert.status}>
                    <StatusIcon size={16} stroke={2} />
                    {t.status[alert.status]}
                  </span>
                ),
              },
              {
                label: field('incident'),
                value: alert.incident && (
                  <a className="text-link" href={incidentHref(alert.incident.id)}>
                    {t.incidents.number(alert.incident.id)} · {incidentTitle(alert.incident, lang, t)}
                  </a>
                ),
              },
              { label: field('review'), value: alert.review ? t.reviewStates[alert.review === 1 ? 'waiting' : 'checked'] : null },
              { label: field('assignee'), value: alert.assignee },
              {
                label: field('verdict'),
                value: alert.verdict && (
                  <span className="state">
                    <Bead tone={VERDICT_TONES[alert.verdict]} />
                    {t.verdicts[alert.verdict]}
                  </span>
                ),
              },
              { label: field('detectedAt'), value: formatDateTime(alert.detected_at), mono: true },
              { label: field('eventTime'), value: formatDateTime(alert.event_time), mono: true },
              { label: field('resolvedAt'), value: formatDateTime(alert.resolved_at), mono: true },
            ]}
          />
        </section>

        <Section title={t.sections.triage}>
          <Facts
            facts={[
              {
                // What the triage decided, not the state the analysts have put the alert in since
                label: field('decision'),
                value: t.decision[(alert.triage_action ?? (alert.status === 'closed' ? 'close' : 'escalate')) === 'close' ? 'closed' : 'escalated'],
              },
              { label: field('tier'), value: t.tier[alert.triage_tier] },
              { label: field('reason'), value: triageReason(alert.triage_reason, lang) },
              { label: field('probability'), value: alert.confidence === null ? null : <Meter value={alert.confidence} /> },
              { label: field('closestAttack'), value: alert.predicted_attack && attackName(alert.predicted_attack, lang) },
              { label: field('timesInTraining'), value: text(features.signature_times_in_training), mono: true },
            ]}
          />
        </Section>

        <AlertHistory alert={alert} />

        <Section title={t.sections.connection}>
          <Facts
            facts={[
              { label: field('source'), value: endpoint(alert.src_ip, alert.src_port), mono: true },
              { label: field('destination'), value: endpoint(alert.dest_ip, alert.destination_port), mono: true },
              { label: field('protocol'), value: alert.protocol, mono: true },
              { label: field('appProtocol'), value: text(data.app_proto), mono: true },
              { label: field('direction'), value: text(data.direction), mono: true },
              { label: field('flowStart'), value: formatDateTime(flow.start), mono: true },
              {
                label: field('flowAge'),
                value: typeof features.flow_age === 'number' ? `${features.flow_age.toFixed(1)} s` : null,
                mono: true,
              },
              { label: field('packets'), value: pair(flow.pkts_toserver, flow.pkts_toclient), mono: true },
              { label: field('bytes'), value: pair(flow.bytes_toserver, flow.bytes_toclient), mono: true },
            ]}
          />
        </Section>

        {applications.map(([name, value]) => (
          <Section key={name} title={t.appLayer(name.toUpperCase())}>
            <Facts facts={flatten(value as Json).map(([label, shown]) => ({ label, value: shown, mono: true }))} />
          </Section>
        ))}
        {files.length > 0 && (
          <Section title={t.appLayer('FILES')}>
            <Facts facts={flatten({ files }).map(([label, shown]) => ({ label, value: shown, mono: true }))} />
          </Section>
        )}

        <Section title={t.sections.rule}>
          <Facts
            facts={[
              { label: field('signatureId'), value: text(alert.signature_id), mono: true },
              { label: field('revision'), value: text(rule.rev), mono: true },
              { label: field('category'), value: alert.category },
              { label: field('ruleSeverity'), value: text(rule.severity), mono: true },
              { label: field('authorSeverity'), value: text(metadata.signature_severity) },
              { label: field('attackTarget'), value: text(metadata.attack_target) },
              { label: field('affectedProduct'), value: text(metadata.affected_product) },
              { label: field('ruleConfidence'), value: text(metadata.confidence) },
              { label: field('created'), value: ruleDate(metadata.created_at), mono: true },
              { label: field('updated'), value: ruleDate(metadata.updated_at), mono: true },
              {
                label: field('siemRule'),
                value: siemRule?.id ? `${siemRule.id} · ${siemRule.description ?? ''}` : null,
              },
              { label: field('siemLevel'), value: text(siemRule?.level), mono: true },
            ]}
          />
        </Section>

        <Section title={t.sections.context}>
          <Facts
            facts={[
              { label: field('srcAlerts'), value: text(features.src_alerts), mono: true },
              { label: field('srcSignatures'), value: text(features.src_signatures), mono: true },
              { label: field('srcDestPorts'), value: text(features.src_dest_ports), mono: true },
              { label: field('pairAlerts'), value: text(features.pair_alerts), mono: true },
              { label: field('signatureAlerts'), value: text(features.signature_alerts), mono: true },
            ]}
          />
        </Section>
      </Columns>

      {alert.siem && (
        <Section title={t.sections.raw}>
          <pre className="raw-json">{JSON.stringify(alert.siem, null, 2)}</pre>
        </Section>
      )}

      <AlertChat alertId={alert.id} />
    </div>
  )
}
