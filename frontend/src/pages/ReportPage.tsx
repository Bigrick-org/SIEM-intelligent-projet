import { useQuery } from '@tanstack/react-query'
import { IconArrowLeft, IconLoader2, IconPrinter, IconServerOff } from '@tabler/icons-react'
import { GATE_TONES, KIND_TONES } from '../alertValues.ts'
import { fetchReport, type Report, type ReportFigure } from '../api.ts'
import { Bead } from '../components/charts.tsx'
import { GlowButton } from '../components/GlowButton.tsx'
import { PageMessage } from '../components/Panels.tsx'
import { attackName, formatDateTime, formatDuration, formatNumber } from '../format.ts'
import { messagesOf, useI18n } from '../i18n.ts'
import { incidentTitle } from '../incidentText.ts'
import { listHref } from './index.ts'

type Figures = Report['figures']

// The figures of the report, in the order it gives them, with how each one is written
const FIGURES: { key: ReportFigure; share?: keyof Figures; duration?: boolean }[] = [
  { key: 'received' },
  { key: 'closed_automatically', share: 'closed_automatically_percent' },
  { key: 'closed_by_the_rules' },
  { key: 'closed_by_the_classifier' },
  { key: 'escalated_to_the_team', share: 'escalated_percent' },
  { key: 'incidents' },
  { key: 'open_incidents' },
  { key: 'confirmed_attacks' },
  { key: 'false_alarms_found_by_the_team' },
  { key: 'legitimate_activity_found_by_the_team' },
  { key: 'actions_of_the_team' },
  { key: 'mean_seconds_to_acknowledge', duration: true },
  { key: 'mean_seconds_to_close', duration: true },
  { key: 'closed_alerts_waiting_for_a_check' },
]

// On paper the report is in the light theme, whatever the theme of the screen
function printReport() {
  const root = document.documentElement
  const theme = root.dataset.theme
  root.dataset.theme = 'light'
  window.addEventListener('afterprint', () => {
    if (theme) root.dataset.theme = theme
  }, { once: true })
  window.print()
}

// A report for management, as it was written: in its own language, whatever the language of the interface, so that
// it reads as one document. The key above it prints it.
export function ReportPage({ reportId }: { reportId: number }) {
  const { t } = useI18n()
  const query = useQuery({ queryKey: ['report', reportId], queryFn: () => fetchReport(reportId), retry: false })

  const back = (
    <a className="glow-btn glow-btn-sm alert-back" href={listHref('reports')}>
      <IconArrowLeft size={14} stroke={2} />
      {t.reports.back}
    </a>
  )

  if (query.isPending) return <PageMessage icon={IconLoader2} className="animate-spin">{t.reports.loading}</PageMessage>
  if (query.isError) {
    const missing = query.error.message.startsWith('404')
    return (
      <div className="alert-page">
        {back}
        <PageMessage icon={IconServerOff}>{missing ? t.reports.missing : t.apiDown(query.error.message)}</PageMessage>
      </div>
    )
  }

  const report = query.data
  const lang = report.lang
  const d = messagesOf(lang)
  const number = (value: number) => formatNumber(value, lang)
  const figures = report.figures
  const day = new Intl.DateTimeFormat(lang === 'fr' ? 'fr-CA' : 'en-CA', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
  const writer = report.summary.written_by === 'code'
    ? d.reports.document.writtenByCode
    : d.reports.document.writtenByModel(report.summary.written_by)

  function figure({ key, share, duration }: (typeof FIGURES)[number]) {
    const value = figures[key] as number | null
    if (value === null || value === undefined) return '–'
    if (duration) return formatDuration(value, lang)
    return share ? `${number(value)} (${d.percent(figures[share] as number)})` : number(value)
  }

  return (
    <div className="alert-page animate-slide-up">
      <div className="alert-toolbar">
        {back}
        <div className="alert-actions">
          <GlowButton size="sm" className="toolbar-btn" onClick={printReport}>
            <IconPrinter size={15} stroke={2} />
            {t.reports.print}
          </GlowButton>
        </div>
      </div>

      <article className="panel report" lang={lang}>
        <header className="report-head">
          <h1 className="report-title">{d.reports.document.title}</h1>
          <p className="report-period">
            {d.reports.document.period(formatDateTime(report.period.first_packet) ?? '–', formatDateTime(report.period.last_alert) ?? '–')}
          </p>
          <p className="report-meta">
            <span>{d.reports.document.generatedAt(formatDateTime(report.generated_at ?? report.created_at) ?? '')}</span>
            <span className="state">
              <Bead tone={GATE_TONES[report.gate]} />
              {d.reports.gates[report.gate]}
            </span>
            <span>{writer}</span>
          </p>
        </header>

        <section className="report-section">
          <h2>{d.reports.document.summary}</h2>
          <p className="report-text">{report.summary.text}</p>
          {report.summary.highlights.length > 0 && (
            <ul className="report-highlights">
              {report.summary.highlights.map((highlight, index) => <li key={index}>{highlight}</li>)}
            </ul>
          )}
        </section>

        <section className="report-section">
          <h2>{d.reports.document.figures}</h2>
          <dl className="report-figures">
            {FIGURES.map((entry) => (
              <div key={entry.key}>
                <dt>{d.reports.figures[entry.key]}</dt>
                <dd>{figure(entry)}</dd>
              </div>
            ))}
          </dl>
        </section>

        {report.incidents.length > 0 && (
          <section className="report-section">
            <h2>{d.reports.document.incidents}</h2>
            <div className="overflow-x-auto">
              <table className="mini-table">
                <thead>
                  <tr>
                    <th>{d.incidents.columns.incident}</th>
                    <th>{d.incidents.columns.kind}</th>
                    <th>{d.incidents.columns.severity}</th>
                    <th className="text-right">{d.incidents.columns.alerts}</th>
                    <th>{d.incidents.columns.status}</th>
                  </tr>
                </thead>
                <tbody>
                  {report.incidents.map((incident) => (
                    <tr key={incident.id}>
                      <td>
                        <span className="block font-medium">{incidentTitle(incident, lang, d)}</span>
                        <span className="block text-[0.72rem] text-text-tertiary">
                          {d.incidents.number(incident.id)}
                          {incident.attack && ` · ${attackName(incident.attack, lang)}`}
                        </span>
                      </td>
                      <td>
                        <span className="state whitespace-nowrap">
                          <Bead tone={KIND_TONES[incident.kind]} />
                          {d.incidents.kinds[incident.kind]}
                        </span>
                      </td>
                      <td className="whitespace-nowrap">{incident.severity && d.severity[incident.severity]}</td>
                      <td className="text-right font-mono text-[0.72rem] tabular-nums">{number(incident.alerts)}</td>
                      <td className="whitespace-nowrap">{d.status[incident.status]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {report.days.length > 0 && (
          <section className="report-section">
            <h2>{d.reports.document.days}</h2>
            <table className="mini-table">
              <thead>
                <tr>
                  <th>{d.reports.document.day}</th>
                  <th className="text-right">{d.reports.document.received}</th>
                  <th className="text-right">{d.reports.document.escalated}</th>
                </tr>
              </thead>
              <tbody>
                {report.days.map((entry) => (
                  <tr key={entry.day}>
                    <td>{day.format(new Date(`${entry.day}T12:00:00Z`))}</td>
                    <td className="text-right font-mono text-[0.72rem] tabular-nums">{number(entry.received)}</td>
                    <td className="text-right font-mono text-[0.72rem] tabular-nums">{number(entry.escalated)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {Object.keys(report.models ?? {}).length > 0 && (
          <section className="report-section">
            <h2>{d.reports.document.models}</h2>
            <table className="mini-table">
              <thead>
                <tr>
                  <th>{d.reports.document.tier}</th>
                  <th>{d.reports.document.model}</th>
                  <th className="text-right">{d.reports.document.calls}</th>
                  <th className="text-right">{d.reports.document.succeeded}</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(report.models).map(([tier, model]) => (
                  <tr key={tier}>
                    <td>{d.detection.tier(Number(tier))}</td>
                    <td className="font-mono text-[0.72rem]">{model.model ?? '–'}</td>
                    <td className="text-right font-mono text-[0.72rem] tabular-nums">{number(model.calls)}</td>
                    <td className="text-right font-mono text-[0.72rem] tabular-nums">{number(model.ok)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
      </article>
    </div>
  )
}
