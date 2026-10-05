import type { TablerIcon } from '@tabler/icons-react'

interface StatTileProps {
  label: string
  value: number | undefined
  icon: TablerIcon
  // True while the view of the tile is the one shown in the table
  active: boolean
  // What a click does, for the tooltip
  hint: string
  onClick: () => void
}

// A count that is also a button: a small heading (icon and label) over a large number.
// Clicking it changes what the table shows (styles are in index.css, .stat-tile).
export function StatTile({ label, value, icon: Icon, active, hint, onClick }: StatTileProps) {
  return (
    <button type="button" className="stat-tile panel animate-slide-up" aria-pressed={active} title={hint} onClick={onClick}>
      <span className="stat-caption">
        <Icon stroke={2} className="stat-icon text-accent-blue" />
        <span className="stat-label">{label}</span>
      </span>
      <span className={value === undefined ? 'stat-value show-if-slow' : 'stat-value'}>{value ?? '–'}</span>
    </button>
  )
}
