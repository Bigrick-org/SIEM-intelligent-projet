import type { TablerIcon } from '@tabler/icons-react'
import { useId } from 'react'

// An icon drawn in coloured glass, as the blue icons of the tiles of the alerts are (#glass-blue in App.tsx): light
// at its top, its colour in its middle, deeper at its bottom. Its colour is --tone, set on what holds it; the
// gradient is defined beside the icon so that it takes that colour (index.css, .glass-stop-*).
export function GlassIcon({ icon: Icon, size = 18, className }: { icon: TablerIcon; size?: number; className?: string }) {
  const id = `glass-${useId().replace(/[^a-zA-Z0-9-]/g, '')}`
  return (
    <>
      <svg width="0" height="0" className="absolute" aria-hidden="true" focusable="false">
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" y1="2" x2="0" y2="22">
          <stop offset="0" className="glass-stop-top" />
          <stop offset="0.55" className="glass-stop-mid" />
          <stop offset="1" className="glass-stop-bottom" />
        </linearGradient>
      </svg>
      <Icon size={size} stroke={2} className={className} style={{ stroke: `url(#${id}) var(--tone)` }} />
    </>
  )
}
