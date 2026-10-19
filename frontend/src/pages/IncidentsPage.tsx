import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { IconBriefcase, IconChevronLeft, IconChevronRight, IconLoader2, IconServerOff } from '@tabler/icons-react'
import { useEffect, useState, type CSSProperties } from 'react'
import { INCIDENT_KINDS, KIND_TONES, STATUSES, STATUS_ICONS } from '../alertValues.ts'
import { fetchIncidents, type IncidentFilters, type IncidentPage, type Status } from '../api.ts'
import { Bead } from '../components/charts.tsx'
import { FilterChip } from '../components/FilterBar.tsx'
import { GlowButton } from '../components/GlowButton.tsx'
import { PageMessage } from '../components/Panels.tsx'
import { formatDateTime, formatNumber } from '../format.ts'
import { useI18n } from '../i18n.ts'
import { incidentTitle } from '../incidentText.ts'
import { incidentHref, incidentsHref, linkedIncidentFilters, navigate, rememberList, useHash, type LinkedIncidentFilters } from './index.ts'

const PAGE_SIZE = 20
const REFRESH_MS = 15000
const STATUS_FILTERS: (Status | 'open')[] = ['open', ...STATUSES]
// The other sorts than the default one, the most recent first
const SORTS: NonNullable<IncidentFilters['sort']>[] = ['severity', 'alerts']

// The filters an address gives: "open" when it names no state, none for "all"
function fromAddress(linked: LinkedIncidentFilters | null): IncidentFilters {
  const status = linked?.status ?? 'open'
  return { kind: linked?.kind, status: status === 'all' ? undefined : status }
}

// How many incidents a kind or a state holds, within the other filter
function countWhere(counts: IncidentPage['counts'] | undefined, kind?: string, status?: Status | 'open') {
  if (!counts) return undefined
  let total = 0
  for (const [kindName, byStatus] of Object.entries(counts)) {
    if (kind && kindName !== kind) continue
    for (const [statusName, count] of Object.entries(byStatus ?? {})) {
      if (status === 'open' ? statusName === 'closed' : status && statusName !== status) continue
      total += count ?? 0
    }
  }
  return total
}

// The incidents: the escalated alerts that tell one story, grouped by the harness, the work of the analysts.
// The open ones by default, those that received alerts last first.
export function IncidentsPage() {
  const { lang, t } = useI18n()
  const hash = useHash()
  // The kind and the state come from the address ("#/incidents?kind=burst"), so that links lead to a view of the list
  const [filters, setFilters] = useState<IncidentFilters>(() => fromAddress(linkedIncidentFilters(hash)))
  const [page, setPage] = useState(0)
  const [seenHash, setSeenHash] = useState(hash)
  const linked = linkedIncidentFilters(hash)
  if (linked && hash !== seenHash) {
    setSeenHash(hash)
    const next = fromAddress(linked)
    if (next.kind !== filters.kind || next.status !== filters.status) {
      setFilters({ ...filters, ...next })
      setPage(0)
    }
  }

  // The key back from an incident returns to the list with its filters
  useEffect(() => {
    if (linkedIncidentFilters(hash)) rememberList('incidents', hash)
  }, [hash])
  const [openFilter, setOpenFilter] = useState<string | null>(null)
  const query = useQuery({
    queryKey: ['incidents', page, filters],
    queryFn: () => fetchIncidents({ ...filters, limit: PAGE_SIZE, offset: page * PAGE_SIZE }),
    refetchInterval: REFRESH_MS,
    placeholderData: keepPreviousData,
  })
  const number = (value: number) => formatNumber(value, lang)

  function change(next: IncidentFilters) {
    setFilters(next)
    setPage(0)
    navigate(incidentsHref({ kind: next.kind, status: next.status ?? 'all' }))
  }

  if (query.isError) return <PageMessage icon={IconServerOff}>{t.apiDown(query.error.message)}</PageMessage>
  if (query.isPending) return <PageMessage icon={IconLoader2} className="animate-spin">{t.loading}</PageMessage>

  const { total, items, counts } = query.data
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const everything = countWhere(counts)

  return (
    <section className="panel animate-slide-up">
      <div className="panel-header">
        <h2 className="panel-title px-1">{t.incidents.title}</h2>
        <div className="divider-v mx-1" />
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2" role="group" aria-label={t.filters}>
          <FilterChip
            filterKey="incident-kind"
            label={t.incidents.filterKind}
            allLabel={t.incidents.allKinds}
            total={countWhere(counts, undefined, filters.status)}
            value={filters.kind}
            options={INCIDENT_KINDS.map((kind) => ({
              value: kind,
              label: t.incidents.kinds[kind],
              count: countWhere(counts, kind, filters.status),
              mark: <Bead tone={KIND_TONES[kind]} />,
            }))}
            open={openFilter === 'incident-kind'}
            onOpenChange={setOpenFilter}
            onSelect={(value) => change({ ...filters, kind: value as IncidentFilters['kind'] })}
          />
          <FilterChip
            filterKey="incident-status"
            label={t.filterStatus}
            allLabel={t.allStatuses}
            total={countWhere(counts, filters.kind)}
            value={filters.status}
            options={STATUS_FILTERS.map((status) => {
              const Icon = status === 'open' ? null : STATUS_ICONS[status]
              return {
                value: status,
                label: t.incidents.statuses[status],
                count: countWhere(counts, filters.kind, status),
                mark: Icon ? <Icon size={15} stroke={1.75} className="shrink-0" /> : <span className="w-[15px]" />,
              }
            })}
            open={openFilter === 'incident-status'}
            onOpenChange={setOpenFilter}
            onSelect={(value) => change({ ...filters, status: value as IncidentFilters['status'] })}
          />
          <FilterChip
            filterKey="incident-sort"
            label={t.incidents.sort}
            allLabel={t.incidents.sorts.recent}
            total={undefined}
            value={filters.sort}
            showCounts={false}
            options={SORTS.map((sort) => ({ value: sort, label: t.incidents.sorts[sort], count: undefined }))}
            open={openFilter === 'incident-sort'}
            onOpenChange={setOpenFilter}
            onSelect={(value) => change({ ...filters, sort: value as IncidentFilters['sort'] })}
          />
        </div>
      </div>

      {total === 0 ? (
        <div className="flex flex-col items-center gap-3 px-4 py-14 text-center">
          <IconBriefcase size={24} stroke={1.5} className="text-text-tertiary" />
          <p className="max-w-md text-[0.8rem] text-text-secondary">{everything ? t.incidents.none : t.incidents.noneYet}</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>{t.incidents.columns.incident}</th>
                <th>{t.incidents.columns.kind}</th>
                <th>{t.incidents.columns.severity}</th>
                <th className="text-right">{t.incidents.columns.alerts}</th>
                <th>{t.incidents.columns.last}</th>
                <th>{t.incidents.columns.status}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((incident) => {
                const StatusIcon = STATUS_ICONS[incident.status]
                const open = incident.new_alerts + incident.acknowledged_alerts
                const tone = { '--tone': `var(--severity-${incident.severity ?? 'low'})` } as CSSProperties
                return (
                  <tr
                    key={incident.id}
                    className="alert-row"
                    onClick={(event) => {
                      const target = event.target as Element
                      if (!target.closest('a') && !window.getSelection()?.toString()) window.location.hash = incidentHref(incident.id)
                    }}
                  >
                    <td className="incident-cell">
                      <a className="row-link font-medium" href={incidentHref(incident.id)}>
                        {incidentTitle(incident, lang, t)}
                      </a>
                      <span className="incident-sub">
                        {t.incidents.number(incident.id)}
                        {' · '}
                        {t.incidents.machines(incident.host_count)}
                        {' · '}
                        {t.incidents.signatures(incident.signature_count)}
                      </span>
                    </td>
                    <td>
                      <span className="state whitespace-nowrap">
                        <Bead tone={KIND_TONES[incident.kind]} />
                        {t.incidents.kinds[incident.kind]}
                      </span>
                    </td>
                    <td>
                      {incident.severity && (
                        <span className="severity">
                          <span className="severity-dot" style={tone} />
                          {t.severity[incident.severity]}
                        </span>
                      )}
                    </td>
                    <td className="text-right font-mono text-[0.74rem] whitespace-nowrap tabular-nums">
                      {number(incident.alerts)}
                      {open > 0 && open < incident.alerts && (
                        <span className="block text-[0.68rem] text-text-tertiary">{t.incidents.openAlerts(open)}</span>
                      )}
                    </td>
                    <td className="font-mono text-[0.72rem] whitespace-nowrap text-text-secondary tabular-nums">
                      {formatDateTime(incident.last_detected)}
                    </td>
                    <td>
                      <span className="status" data-status={incident.status}>
                        <StatusIcon size={16} stroke={2} />
                        {t.status[incident.status]}
                      </span>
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
          <span className="px-1 font-mono text-[0.7rem] text-text-tertiary">{t.incidents.summary(total, page + 1, pageCount)}</span>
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
