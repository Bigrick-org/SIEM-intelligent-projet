import { IconSparkles } from '@tabler/icons-react'
import type { MouseEvent } from 'react'
import { formatNumber } from '../format.ts'
import { useI18n } from '../i18n.ts'
import { FOOTER_PAGES, MENU_PAGES, pageHref, type Page } from '../pages/index.ts'
import { Logo, MenuToggle } from './MenuToggle.tsx'

interface SidePanelProps {
  current: Page
  // Called when a page is picked, so a panel that covers the page can close
  onNavigate: () => void
  // Called by the button in the corner of the menu
  onClose: () => void
  // Total number of alerts, shown beside the page that lists them
  alertCount: number | undefined
  // The assistant beside the page (components/Assistant.tsx): whether it is open, and the key that opens or closes it
  assistantOpen: boolean
  onAssistant: () => void
}

// The menu, from the top of the window to the bottom: the logo and the button that hides the menu, one link per
// page, and at the bottom the assistant and the settings. A line carved into the surface (.groove) separates the
// three parts.
export function SidePanel({ current, onNavigate, onClose, alertCount, assistantOpen, onAssistant }: SidePanelProps) {
  const { lang, t } = useI18n()

  return (
    <aside className="side-panel" aria-label={t.menu}>
      <div className="side-panel-header">
        <Logo />
        <MenuToggle onClick={onClose} />
      </div>
      <div className="groove" />

      <nav className="side-panel-body" aria-label={t.pagesLabel}>
        <h2 className="section-label">{t.menu}</h2>
        {MENU_PAGES.map((page) => (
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
            {page.id === 'alerts' && (
              <span className={alertCount === undefined ? 'menu-count show-if-slow' : 'menu-count'}>{alertCount === undefined ? '–' : formatNumber(alertCount, lang)}</span>
            )}
          </a>
        ))}
      </nav>

      <div className="groove" />
      <div className="side-panel-footer">
        <button type="button" className="menu-item" aria-pressed={assistantOpen} data-assistant-toggle onClick={onAssistant}>
          <span className="flex min-w-0 items-center gap-2.5">
            <IconSparkles size={17} stroke={1.75} className="agent-icon shrink-0" />
            <span className="truncate">{t.assistant.title}</span>
          </span>
        </button>
        {FOOTER_PAGES.map((page) => (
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
          </a>
        ))}
      </div>
    </aside>
  )
}

interface SideRailProps {
  current: Page
  // True while the full menu is open over the page (narrow screens)
  menuOpen: boolean
  onToggle: () => void
  assistantOpen: boolean
  onAssistant: () => void
}

// What is left of the menu once it is hidden: a narrow strip with the same three parts, the logo, the icon of
// each page, and at the bottom the assistant and the settings. No button brings the menu back: a click anywhere on
// the strip does, as its resize pointer says. The logo is that same click for the keyboard: a button named "show
// the menu".
export function SideRail({ current, menuOpen, onToggle, assistantOpen, onAssistant }: SideRailProps) {
  const { t } = useI18n()

  // A click on a page does what it says: only the strip itself brings the menu back
  function onStripClick(event: MouseEvent<HTMLDivElement>) {
    if (!(event.target as Element).closest('a, button')) onToggle()
  }

  return (
    <div className="side-rail" onClick={onStripClick}>
      <button
        type="button"
        className="rail-logo"
        aria-expanded={menuOpen}
        aria-label={t.showMenu}
        title={t.showMenu}
        onClick={onToggle}
      >
        <Logo />
      </button>
      <div className="groove" />

      <nav className="side-rail-pages" aria-label={t.pagesLabel}>
        {MENU_PAGES.map((page) => (
          <a
            key={page.id}
            href={pageHref(page)}
            className="rail-item"
            aria-current={page.id === current.id ? 'page' : undefined}
            aria-label={t.pages[page.id]}
            title={t.pages[page.id]}
          >
            <page.icon size={18} stroke={1.75} />
          </a>
        ))}
      </nav>

      <div className="groove" />
      <div className="side-rail-footer">
        <button
          type="button"
          className="rail-item"
          aria-pressed={assistantOpen}
          aria-label={assistantOpen ? t.assistant.close : t.assistant.open}
          title={assistantOpen ? t.assistant.close : t.assistant.open}
          data-assistant-toggle
          onClick={onAssistant}
        >
          <IconSparkles size={18} stroke={1.75} className="agent-icon" />
        </button>
        {FOOTER_PAGES.map((page) => (
          <a
            key={page.id}
            href={pageHref(page)}
            className="rail-item"
            aria-current={page.id === current.id ? 'page' : undefined}
            aria-label={t.pages[page.id]}
            title={t.pages[page.id]}
          >
            <page.icon size={18} stroke={1.75} />
          </a>
        ))}
      </div>
    </div>
  )
}
