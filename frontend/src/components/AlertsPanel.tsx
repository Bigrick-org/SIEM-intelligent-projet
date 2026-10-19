import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  IconChevronLeft,
  IconChevronRight,
  IconInbox,
  IconLoader2,
  IconServerOff,
  type TablerIcon,
} from '@tabler/icons-react'
import type { CSSProperties, ReactNode } from 'react'
import { STATUS_ICONS } from '../alertValues.ts'
import { fetchAlerts, type AlertFilters, type Stats } from '../api.ts'
import { useI18n } from '../i18n.ts'
import { alertHref } from '../pages/index.ts'
import { triageReason } from '../triageReasons.ts'
import { FilterBar } from './FilterBar.tsx'
import { GlowButton } from './GlowButton.tsx'

const PAGE_SIZE = 20

// Share of the brightest meter color: 0 % at 50 % confidence or less, 100 % at 100 % confidence.
// A classifier is rarely below 50 %, so the tint is spread over the range that actually occurs.
function meterMix(percent: number) {
  return Math.min(100, Math.max(0, (percent - 50) * 2))
}

// 2026-10-04 14:54:00, in the time zone of the browser
function formatDateTime(iso: string) {
  const date = new Date(iso)
  return `${date.toLocaleDateString('fr-CA')} ${date.toLocaleTimeString('en-GB')}`
}

interface MessageProps {
  icon: TablerIcon
  className?: string
  // True for a message that stands in for what is loading: it shows only if the loading takes a while
  late?: boolean
  children: ReactNode
}

function Message({ icon: Icon, className = '', late = false, children }: MessageProps) {
  return (
    <div className={`${late ? 'show-if-slow' : 'animate-fade-in'} flex flex-col items-center gap-3 px-4 py-14 text-center`}>
      <Icon size={24} stroke={1.5} className={`text-text-tertiary ${className}`} />
      <p className="max-w-sm text-[0.8rem] text-text-secondary">{children}</p>
    </div>
  )
}

interface AlertsPanelProps {
  stats: Stats | undefined
  filters: AlertFilters
  onFiltersChange: (filters: AlertFilters) => void
  page: number
  onPageChange: (page: number) => void
  refreshMs: number
}

export function AlertsPanel(props: AlertsPanelProps) {
  const { stats, filters, onFiltersChange, page, onPageChange, refreshMs } = props
  const { lang, t } = useI18n()

  const alerts = useQuery({
    queryKey: ['alerts', page, filters],
    queryFn: () => fetchAlerts({ ...filters, limit: PAGE_SIZE, offset: page * PAGE_SIZE }),
    refetchInterval: refreshMs,
    placeholderData: keepPreviousData,
  })

  const total = alerts.data?.total ?? 0
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    // No overflow clipping here: the lists of the filters open over the table and may be taller than the panel
    <section className="panel animate-slide-up">
      <div className="panel-header">
        <h2 className="panel-title px-1">{t.alerts}</h2>
        <div className="divider-v mx-1" />
        <FilterBar stats={stats} filters={filters} onChange={onFiltersChange} />
      </div>

      {alerts.isError ? (
        <Message icon={IconServerOff}>{t.apiDown(alerts.error.message)}</Message>
      ) : alerts.isPending ? (
        <Message icon={IconLoader2} className="animate-spin" late>
          {t.loadingAlerts}
        </Message>
      ) : total === 0 ? (
        <Message icon={IconInbox}>{t.noAlerts}</Message>
      ) : (
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>{t.columns.detectedAt}</th>
                <th>{t.columns.signature}</th>
                <th>{t.columns.severity}</th>
                <th>{t.columns.confidence}</th>
                <th className="text-right">{t.columns.port}</th>
                <th>{t.columns.status}</th>
              </tr>
            </thead>
            <tbody>
              {alerts.data.items.map((alert) => {
                const StatusIcon = STATUS_ICONS[alert.status]
                // A rule closed the alert before the model: there is no probability to show
                const percent = alert.confidence === null ? null : Math.round(alert.confidence * 100)
                const tone = { '--tone': `var(--severity-${alert.severity})` } as CSSProperties
                return (
                  // The whole row opens the alert; its title is the link, for the keyboard and a new tab
                  <tr
                    key={alert.id}
                    className="alert-row"
                    onClick={(event) => {
                      const target = event.target as Element
                      if (!target.closest('a') && !window.getSelection()?.toString()) window.location.hash = alertHref(alert.id)
                    }}
                  >
                    <td className="font-mono text-[0.72rem] whitespace-nowrap text-text-secondary tabular-nums">
                      {formatDateTime(alert.detected_at)}
                    </td>
                    <td className="max-w-[26rem] truncate font-medium">
                      <a className="row-link" href={alertHref(alert.id)} title={alert.signature}>
                        {lang === 'fr' ? alert.summary_fr : alert.summary_en}
                      </a>
                    </td>
                    <td>
                      <span className="severity">
                        <span className="severity-dot" style={tone} />
                        {t.severity[alert.severity]}
                      </span>
                    </td>
                    <td>
                      {percent === null ? (
                        <span className="font-mono text-[0.74rem] text-text-tertiary">–</span>
                      ) : (
                        <div className="flex items-center gap-2">
                          <div className="meter">
                            <span style={{ width: `${percent}%`, '--mix': `${meterMix(percent)}%` } as CSSProperties} />
                          </div>
                          <span className="font-mono text-[0.74rem] font-semibold tabular-nums">{t.percent(percent)}</span>
                        </div>
                      )}
                    </td>
                    <td className="text-right font-mono text-[0.72rem] text-text-secondary tabular-nums">
                      {alert.destination_port}
                    </td>
                    <td>
                      {/* Why the triage escalated or closed it */}
                      <span className="status" data-status={alert.status} title={triageReason(alert.triage_reason, lang)}>
                        <StatusIcon size={16} stroke={2} />
                        {t.status[alert.status]}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Without the API the counts below are stale and the pages cannot load.
          Before its first answer there is nothing to count yet. */}
      {!alerts.isError && !alerts.isPending && (
        <div className="panel-footer">
          <span className="px-1 font-mono text-[0.7rem] text-text-tertiary">
            {t.pageSummary(total, page + 1, pageCount)}
          </span>
          <div className="flex gap-2">
            <GlowButton size="sm" disabled={page === 0} onClick={() => onPageChange(page - 1)}>
              <IconChevronLeft size={14} stroke={2} />
              {t.previous}
            </GlowButton>
            <GlowButton size="sm" disabled={page + 1 >= pageCount} onClick={() => onPageChange(page + 1)}>
              {t.next}
              <IconChevronRight size={14} stroke={2} />
            </GlowButton>
          </div>
        </div>
      )}
    </section>
  )
}
