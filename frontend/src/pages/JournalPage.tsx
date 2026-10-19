import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { IconChevronLeft, IconChevronRight, IconHistory, IconLoader2, IconServerOff } from '@tabler/icons-react'
import { useState } from 'react'
import { ACTION_ICONS, VERDICT_TONES } from '../alertValues.ts'
import { fetchActivity } from '../api.ts'
import { Bead } from '../components/charts.tsx'
import { GlowButton } from '../components/GlowButton.tsx'
import { PageMessage } from '../components/Panels.tsx'
import { formatDateTime, formatNumber } from '../format.ts'
import { useI18n } from '../i18n.ts'
import { incidentTitle } from '../incidentText.ts'
import { alertHref, incidentHref } from './index.ts'

const PAGE_SIZE = 25
const REFRESH_MS = 15000

// The journal of the activity: who did what with which alert or incident, newest first. An action applied to an
// alert and to the alerts like it, or to every alert of an incident, is one entry. Nothing here comes from the SIEM:
// the analysts' actions stay in the harness.
export function JournalPage() {
  const { lang, t } = useI18n()
  const [page, setPage] = useState(0)
  const query = useQuery({
    queryKey: ['activity', page],
    queryFn: () => fetchActivity(PAGE_SIZE, page * PAGE_SIZE),
    refetchInterval: REFRESH_MS,
    placeholderData: keepPreviousData,
  })

  if (query.isError) return <PageMessage icon={IconServerOff}>{t.apiDown(query.error.message)}</PageMessage>
  if (query.isPending) return <PageMessage icon={IconLoader2} className="animate-spin">{t.loading}</PageMessage>

  const { total, items } = query.data
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <section className="panel animate-slide-up">
      <div className="panel-header">
        <h2 className="panel-title px-1">{t.journal.title}</h2>
      </div>

      {total === 0 ? (
        <div className="flex flex-col items-center gap-3 px-4 py-14 text-center">
          <IconHistory size={24} stroke={1.5} className="text-text-tertiary" />
          <p className="max-w-md text-[0.8rem] text-text-secondary">{t.journal.empty}</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>{t.journal.columns.at}</th>
                <th>{t.journal.columns.analyst}</th>
                <th>{t.journal.columns.action}</th>
                <th>{t.journal.columns.alert}</th>
                <th>{t.journal.columns.detail}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((entry, index) => {
                const Icon = ACTION_ICONS[entry.action]
                // An action on a whole incident opens the incident
                const href = entry.incident ? incidentHref(entry.incident.id) : alertHref(entry.alert_id)
                return (
                  <tr
                    key={`${entry.at}-${entry.alert_id}-${index}`}
                    className="alert-row"
                    onClick={(event) => {
                      const target = event.target as Element
                      if (!target.closest('a') && !window.getSelection()?.toString()) window.location.hash = href
                    }}
                  >
                    <td className="font-mono text-[0.72rem] whitespace-nowrap text-text-secondary tabular-nums">
                      {formatDateTime(entry.at)}
                    </td>
                    <td className="whitespace-nowrap">{entry.analyst || t.someAnalyst}</td>
                    <td>
                      <span className="journal-action" data-action={entry.action}>
                        <Icon size={16} stroke={2} />
                        {t.journal.actions[entry.action]}
                      </span>
                    </td>
                    <td className="journal-alert">
                      {entry.incident ? (
                        <>
                          <a className="row-link font-medium" href={href}>
                            {t.incidents.number(entry.incident.id)} · {incidentTitle(entry.incident, lang, t)}
                          </a>
                          {entry.action !== 'comment' && (
                            <span className="block text-[0.72rem] text-text-tertiary">
                              {t.journal.ofIncident(entry.alerts)}
                            </span>
                          )}
                        </>
                      ) : (
                        <>
                          <a className="row-link font-medium" href={href} title={entry.signature}>
                            {lang === 'fr' ? entry.summary_fr : entry.summary_en}
                          </a>
                          {entry.alerts > 1 && (
                            <span className="block text-[0.72rem] text-text-tertiary">
                              {t.journal.others(formatNumber(entry.alerts - 1, lang))}
                            </span>
                          )}
                        </>
                      )}
                    </td>
                    <td className="journal-detail">
                      {entry.verdict && (
                        <span className="state">
                          <Bead tone={VERDICT_TONES[entry.verdict]} />
                          {t.verdicts[entry.verdict]}
                        </span>
                      )}
                      {entry.comment && <span className="journal-comment">{entry.comment}</span>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {total > 0 && (
        <div className="panel-footer">
          <span className="px-1 font-mono text-[0.7rem] text-text-tertiary">{t.journal.summary(total, page + 1, pageCount)}</span>
          <div className="flex gap-2">
            <GlowButton size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>
              <IconChevronLeft size={14} stroke={2} />
              {t.previous}
            </GlowButton>
            <GlowButton size="sm" disabled={page + 1 >= pageCount} onClick={() => setPage(page + 1)}>
              {t.next}
              <IconChevronRight size={14} stroke={2} />
            </GlowButton>
          </div>
        </div>
      )}
    </section>
  )
}
