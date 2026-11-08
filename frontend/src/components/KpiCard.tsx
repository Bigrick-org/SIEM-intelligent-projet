import type { TablerIcon } from '@tabler/icons-react'
import type { CSSProperties, ReactNode } from 'react'
import { GlassIcon } from './GlassIcon.tsx'

interface KpiCardProps {
  icon: TablerIcon
  label: string
  // Already written (format.ts)
  value: string
  // The colour of what the figure is about, that of its icon
  tone: string
  // What the figure means, in one line
  children?: ReactNode
  // A bar at the bottom of the card, at the same place in every card (charts.tsx: ShareBar, SplitBar)
  bar: ReactNode
  // How the figure is counted, in the tooltip
  title?: string
}

// A key figure of the dashboard. Every one is made the same way, so that the row reads at a glance: the name with
// its icon in the colour of its subject, the figure, a line of context, and a bar
// (styles are in index.css, .kpi-card)
export function KpiCard({ icon: Icon, label, value, tone, children, bar, title }: KpiCardProps) {
  return (
    <div className="kpi-card panel animate-slide-up" style={{ '--tone': tone } as CSSProperties} title={title}>
      <span className="kpi-card-label">
        <GlassIcon icon={Icon} className="kpi-card-icon" />
        {label}
      </span>
      <span className="kpi-card-value">{value}</span>
      {children && <span className="kpi-card-sub">{children}</span>}
      <span className="kpi-card-bar">{bar}</span>
    </div>
  )
}
