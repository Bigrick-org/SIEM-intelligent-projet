import { IconLayoutSidebar } from '@tabler/icons-react'
import type { CSSProperties } from 'react'
import { useI18n } from '../i18n.ts'
import { GlowButton } from './GlowButton.tsx'

interface TopBarProps {
  online: boolean
  panelOpen: boolean
  onTogglePanel: () => void
}

// Three columns: the menu button on the left, the logo in the middle, the state of the connection on the right.
// The two outer columns have the same width, so the logo stays in the middle of the bar.
export function TopBar({ online, panelOpen, onTogglePanel }: TopBarProps) {
  const { t } = useI18n()
  const tone = online ? 'var(--accent-success)' : 'var(--accent-error)'

  return (
    <header className="top-bar sticky top-0 z-30">
      <div className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-3">
        <div className="justify-self-start">
          <GlowButton
            active={panelOpen}
            onClick={onTogglePanel}
            aria-expanded={panelOpen}
            title={panelOpen ? t.hideMenu : t.showMenu}
          >
            <IconLayoutSidebar size={16} stroke={1.75} />
            <span>{t.menu}</span>
          </GlowButton>
        </div>

        {/* public/logo.png cropped to its drawing: the original has wide empty margins */}
        <img src="/logo-cropped.png" alt={t.appName} className="h-9 w-auto" />

        <div className="flex items-center gap-2 justify-self-end text-[0.72rem] font-semibold text-text-secondary">
          <span className="live-dot" style={{ '--tone': tone } as CSSProperties} />
          <span className="hidden sm:inline">{online ? t.connected : t.apiOffline}</span>
        </div>
      </div>
    </header>
  )
}
