import { useQuery } from '@tanstack/react-query'
import { IconFilePlus, IconLoader2, IconReportAnalytics, IconServerOff } from '@tabler/icons-react'
import { GATE_TONES } from '../alertValues.ts'
import { fetchReports } from '../api.ts'
import { Bead } from '../components/charts.tsx'
import { GlowButton } from '../components/GlowButton.tsx'
import { JobProgress } from '../components/JobProgress.tsx'
import { PageMessage } from '../components/Panels.tsx'
import { formatDateTime } from '../format.ts'
import { LANGUAGES, useI18n } from '../i18n.ts'
import { useJob } from '../jobs.ts'
import { reportHref } from './index.ts'

// Read again once a report is written
const AFTER_A_REPORT = ['reports']

// The reports for management: the list of those written, and the key that writes a new one in the language of the
// interface. The code counts the figures; the large model writes only the summary, checked before it is kept.
export function ReportsPage() {
  const { t } = useI18n()
  const query = useQuery({ queryKey: ['reports'], queryFn: fetchReports })
  const writing = useJob('report', AFTER_A_REPORT)

  if (query.isError) return <PageMessage icon={IconServerOff}>{t.apiDown(query.error.message)}</PageMessage>
  if (query.isPending) return <PageMessage icon={IconLoader2} className="animate-spin">{t.loading}</PageMessage>

  const reports = query.data
  // The job shows while it runs, and when it failed, so that its error can be read
  const job = writing.job && (writing.running || writing.job.status === 'failed') ? writing.job : null

  return (
    <section className="panel animate-slide-up">
      <div className="panel-header">
        <h2 className="panel-title px-1">{t.reports.title}</h2>
        <div className="panel-aside">
          <GlowButton size="sm" className="toolbar-btn" title={t.reports.generateHint} disabled={writing.running || writing.starting} onClick={writing.start}>
            <IconFilePlus size={15} stroke={2} />
            {t.reports.generate}
          </GlowButton>
        </div>
      </div>

      {/* Only while a report is written, or when writing it failed: otherwise the column names lie against the bar */}
      {(writing.startError || job) && (
        <div className="panel-body">
          {writing.startError && <p className="action-error">{t.actions.failed(writing.startError.message)}</p>}
          {job && <JobProgress job={job} />}
        </div>
      )}

      {reports.length === 0 ? (
        <div className="flex flex-col items-center gap-3 px-4 pt-6 pb-14 text-center">
          <IconReportAnalytics size={24} stroke={1.5} className="text-text-tertiary" />
          <p className="max-w-md text-[0.8rem] text-text-secondary">{t.reports.none}</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>{t.reports.columns.created}</th>
                <th>{t.reports.columns.lang}</th>
                <th>{t.reports.columns.gate}</th>
                <th>{t.reports.columns.writer}</th>
              </tr>
            </thead>
            <tbody>
              {reports.map((report) => (
                <tr
                  key={report.id}
                  className="alert-row"
                  onClick={(event) => {
                    const target = event.target as Element
                    if (!target.closest('a') && !window.getSelection()?.toString()) window.location.hash = reportHref(report.id)
                  }}
                >
                  <td className="font-mono text-[0.72rem] whitespace-nowrap tabular-nums">
                    <a className="row-link" href={reportHref(report.id)}>{formatDateTime(report.created_at)}</a>
                  </td>
                  <td>{LANGUAGES.find((language) => language.value === report.lang)?.label}</td>
                  <td>
                    <span className="state">
                      <Bead tone={GATE_TONES[report.gate]} />
                      {t.reports.gates[report.gate]}
                    </span>
                  </td>
                  <td className="font-mono text-[0.72rem]">
                    {report.model && report.model !== 'code' ? report.model : t.reports.byCode}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
