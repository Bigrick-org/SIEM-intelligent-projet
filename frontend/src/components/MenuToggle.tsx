import { IconLayoutSidebarLeftCollapse } from '@tabler/icons-react'
import { useI18n } from '../i18n.ts'
import { GlowButton } from './GlowButton.tsx'

// The button that hides the menu, in its top right corner.
// It has no text: what it does is in its tooltip and accessible name.
// Nothing like it shows the menu again: a click on the strip that is left does (see SideRail).
export function MenuToggle({ onClick }: { onClick: () => void }) {
  const { t } = useI18n()

  return (
    <GlowButton className="glow-btn-icon menu-toggle" onClick={onClick} aria-expanded aria-label={t.hideMenu} title={t.hideMenu}>
      <IconLayoutSidebarLeftCollapse size={18} stroke={1.75} />
    </GlowButton>
  )
}

// public/logo2.png cropped to its drawing: the original has wide empty margins, and the opening in its middle
// is filled with white, which is made see-through here. The tab icon (favicon.ico) is made from the same drawing.
// Shown in the top left corner of the menu, open or hidden, in a box as wide as the column of icons under it.
export function Logo() {
  const { t } = useI18n()
  return <img src="/logo-cropped.png" alt={t.appName} className="logo h-9 w-8 object-contain" />
}
