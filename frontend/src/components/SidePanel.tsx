import { useI18n } from '../i18n.ts'
import { PAGES, pageHref, type Page } from '../pages/index.ts'
import type { Theme } from '../theme.ts'
import { SettingsMenu } from './SettingsMenu.tsx'

interface SidePanelProps {
  current: Page
  // Called when a page is picked, so a panel that covers the page can close
  onNavigate: () => void
  // Total number of alerts, shown beside the page that lists them
  alertCount: number | undefined
  theme: Theme
  onThemeChange: (theme: Theme) => void
}

// The menu: one link per page, and the settings at the bottom
export function SidePanel({ current, onNavigate, alertCount, theme, onThemeChange }: SidePanelProps) {
  const { t } = useI18n()

  return (
    <aside className="side-panel panel" aria-label={t.menu}>
      <nav className="side-panel-body" aria-label={t.pagesLabel}>
        <h2 className="section-label">{t.menu}</h2>
        {PAGES.map((page) => (
          <a
            key={page.id}
            href={pageHref(page)}
            className="menu-item"
            aria-current={page.id === current.id ? 'page' : undefined}
            onClick={onNavigate}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <page.icon size={17} stroke={1.75} className="shrink-0" />
              <span className="truncate">{t.pages[page.id]}</span>
            </span>
            {page.id === 'alerts' && <span className="menu-count">{alertCount ?? '–'}</span>}
            {!page.ready && <span className="menu-tag">{t.comingSoon}</span>}
          </a>
        ))}
      </nav>

      <SettingsMenu theme={theme} onThemeChange={onThemeChange} />
    </aside>
  )
}
