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

// A count that is also a button: the icon and the label on the left, the number on the right.
// Clicking it changes what the table shows (styles are in index.css, .stat-tile).
export function StatTile({ label, value, icon: Icon, active, hint, onClick }: StatTileProps) {
  return (
    <button type="button" className="stat-tile panel animate-slide-up" aria-pressed={active} title={hint} onClick={onClick}>
      <span className="flex min-w-0 flex-col gap-2.5">
        <Icon size={28} stroke={1.75} className="shrink-0 text-accent-teal" />
        <span className="stat-label">{label}</span>
      </span>
      <span className="stat-value">{value ?? '–'}</span>
    </button>
  )
}
