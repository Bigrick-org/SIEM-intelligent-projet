import type { TablerIcon } from '@tabler/icons-react'
import { formatNumber } from '../format.ts'
import { ShareBar } from './charts.tsx'
import { useI18n } from '../i18n.ts'

interface StatTileProps {
  label: string
  value: number | undefined
  // Out of how many alerts, and the colour of what the tile counts: the bar under the number shows its share
  total: number | undefined
  tone: string
  icon: TablerIcon
  // True while the view of the tile is the one shown in the table
  active: boolean
  // What a click does, for the tooltip
  hint: string
  onClick: () => void
}

// A count that is also a button, made like a key figure of the dashboard (KpiCard.tsx): a small heading (icon and
// label), the number, and under it a bar in the colour of what it counts, as long as its share of all the alerts.
// Clicking it changes what the table shows (styles are in index.css, .stat-tile).
export function StatTile({ label, value, total, tone, icon: Icon, active, hint, onClick }: StatTileProps) {
  const { lang } = useI18n()
  return (
    <button type="button" className="stat-tile panel animate-slide-up" aria-pressed={active} title={hint} onClick={onClick}>
      <span className="stat-caption">
        <Icon size={18} stroke={2} className="stat-icon text-accent-blue" />
        <span className="stat-label">{label}</span>
      </span>
      <span className={value === undefined ? 'stat-value show-if-slow' : 'stat-value'}>
        {value === undefined ? '–' : formatNumber(value, lang)}
      </span>
      <span className="stat-bar">
        <ShareBar fraction={value && total ? value / total : 0} tone={tone} />
      </span>
    </button>
  )
}
