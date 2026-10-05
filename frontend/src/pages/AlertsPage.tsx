import { IconAlertOctagon, IconBellRinging, IconEyeCheck, IconShieldCheck, type TablerIcon } from '@tabler/icons-react'
import { useState } from 'react'
import { countOf, type AlertFilters, type Stats } from '../api.ts'
import { AlertsPanel } from '../components/AlertsPanel.tsx'
import { StatTile } from '../components/StatTile.tsx'
import { useI18n } from '../i18n.ts'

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
function selectedTile(filters: AlertFilters): Tile | null {
  const applied = Object.values(filters).filter((value) => value !== undefined).length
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
  const [filters, setFilters] = useState<AlertFilters>({})
  const [page, setPage] = useState(0)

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
  }

  // The view of a tile replaces the filters. A second click on the selected tile returns to all the alerts.
  function selectTile(clicked: Tile) {
    changeFilters(clicked === tile ? {} : TILE_FILTERS[clicked])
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
