import { IconAlertOctagon, IconBellRinging, IconEyeCheck, IconShieldCheck, type TablerIcon } from '@tabler/icons-react'
import { useEffect, useState } from 'react'
import { countOf, type AlertFilters, type Stats } from '../api.ts'
import { AlertsPanel } from '../components/AlertsPanel.tsx'
import { StatTile } from '../components/StatTile.tsx'
import { useI18n } from '../i18n.ts'
import { publishAlertFilters } from '../assistant.ts'
import { alertsHref, linkedAlertFilters, navigate, rememberList, useHash } from './index.ts'

// The four tiles above the table, in the order they are shown. Each one is a view of the alerts:
// what nobody has looked at yet, what is urgent, what someone is working on, and what is dealt with.
// The three states of an alert are there, so the tiles of the states add up to all the alerts.
type Tile = 'new' | 'critical' | 'acknowledged' | 'closed'

const TILES: Tile[] = ['new', 'critical', 'acknowledged', 'closed']

const TILE_ICONS: Record<Tile, TablerIcon> = {
  new: IconBellRinging,
  critical: IconAlertOctagon,
  acknowledged: IconEyeCheck,
  closed: IconShieldCheck,
}

// The colour of what each tile counts, the same as everywhere: the states of an alert, the critical severity
const TILE_TONES: Record<Tile, string> = {
  new: 'var(--chart-escalated)',
  critical: 'var(--severity-critical)',
  acknowledged: 'var(--status-acknowledged)',
  closed: 'var(--chart-rules)',
}

// The filter each tile applies
const TILE_FILTERS: Record<Tile, AlertFilters> = {
  critical: { severity: 'critical' },
  new: { status: 'new' },
  acknowledged: { status: 'acknowledged' },
  closed: { status: 'closed' },
}

// The tile whose view the table shows, if any.
// A tile is selected only when its filter is the single one applied, so two tiles are never selected together.
// Without a filter, with another filter, or with a combination made above the table, no tile is selected.
// The order of the list is not a filter: a tile stays selected whatever the order.
function selectedTile(filters: AlertFilters): Tile | null {
  const applied = Object.entries(filters).filter(([key, value]) => key !== 'sort' && value !== undefined).length
  if (applied !== 1) return null
  if (filters.severity === 'critical') return 'critical'
  if (filters.status === 'new') return 'new'
  if (filters.status === 'acknowledged') return 'acknowledged'
  if (filters.status === 'closed') return 'closed'
  return null
}

interface AlertsPageProps {
  stats: Stats | undefined
  refreshMs: number
}

export function AlertsPage({ stats, refreshMs }: AlertsPageProps) {
  const { t } = useI18n()
  const hash = useHash()
  // The address can set the filters other pages link to: "#/alertes?incident=12", "#/alertes?review=waiting",
  // "#/alertes?signature=..." 
  const [filters, setFilters] = useState<AlertFilters>(() => ({ ...linkedAlertFilters(hash) }))
  const [page, setPage] = useState(0)

  // A new address of the list sets those filters again; the address of an alert open over the list changes nothing
  const [seenHash, setSeenHash] = useState(hash)
  const linked = linkedAlertFilters(hash)
  if (linked && hash !== seenHash) {
    setSeenHash(hash)
    if (linked.incident !== filters.incident || linked.review !== filters.review || linked.signature !== filters.signature) {
      setFilters({ ...filters, incident: linked.incident, review: linked.review, signature: linked.signature })
      setPage(0)
    }
  }

  // The key back from an alert returns to the list with its filters
  useEffect(() => {
    if (linkedAlertFilters(hash)) rememberList('alerts', hash)
  }, [hash])

  // The assistant is told the filters in force (assistant.ts)
  useEffect(() => {
    publishAlertFilters(filters)
    return () => publishAlertFilters(null)
  }, [filters])

  const tile = selectedTile(filters)

  // The number each tile shows
  const counts: Record<Tile, number | undefined> = {
    critical: stats && countOf(stats.by_severity, 'critical'),
    new: stats && countOf(stats.by_status, 'new'),
    acknowledged: stats && countOf(stats.by_status, 'acknowledged'),
    closed: stats && countOf(stats.by_status, 'closed'),
  }

  function changeFilters(next: AlertFilters) {
    setFilters(next)
    setPage(0)
    // The address says the filters a link can set, so that back and reload keep them
    navigate(alertsHref({ incident: next.incident, review: next.review, signature: next.signature }))
  }

  // The view of a tile replaces the filters, and keeps the order of the list. A second click on the selected tile
  // returns to all the alerts.
  function selectTile(clicked: Tile) {
    changeFilters({ sort: filters.sort, ...(clicked === tile ? {} : TILE_FILTERS[clicked]) })
  }

  return (
    <>
      <section className="stat-tiles-container" role="group" aria-label={t.views}>
        <div className="stat-tiles">
          {TILES.map((name) => (
            <StatTile
              key={name}
              label={t.tiles[name].label}
              value={counts[name]}
              total={stats?.total}
              tone={TILE_TONES[name]}
              icon={TILE_ICONS[name]}
              active={tile === name}
              hint={t.tiles[name].hint}
              onClick={() => selectTile(name)}
            />
          ))}
        </div>
      </section>

      <AlertsPanel
        stats={stats}
        filters={filters}
        onFiltersChange={changeFilters}
        page={page}
        onPageChange={setPage}
        refreshMs={refreshMs}
      />
    </>
  )
}
