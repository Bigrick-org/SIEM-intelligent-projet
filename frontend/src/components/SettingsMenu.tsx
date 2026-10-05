import { IconChevronUp, IconMoon, IconSettings, IconSun, type TablerIcon } from '@tabler/icons-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { LANGUAGES, useI18n } from '../i18n.ts'
import type { Theme } from '../theme.ts'

const THEMES: { value: Theme; icon: TablerIcon }[] = [
  { value: 'light', icon: IconSun },
  { value: 'dark', icon: IconMoon },
]

interface ChoiceProps<T extends string> {
  // Used to tie the title to its options, so it must be unique in the menu
  id: string
  title: string
  value: T
  options: { value: T; label: ReactNode }[]
  onChange: (value: T) => void
}

// One setting: a title and its options side by side, one of them selected
function Choice<T extends string>({ id, title, value, options, onChange }: ChoiceProps<T>) {
  return (
    <div>
      <div className="section-label" id={id}>
        {title}
      </div>
      <div className="segmented" role="radiogroup" aria-labelledby={id}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={option.value === value}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  )
}

interface SettingsMenuProps {
  // In the strip of a hidden menu: the button is only the icon, and the settings open beside the strip
  compact?: boolean
  theme: Theme
  onThemeChange: (theme: Theme) => void
}

// The last item of the side panel, and the menu that opens above it
export function SettingsMenu({ compact = false, theme, onThemeChange }: SettingsMenuProps) {
  const { lang, setLang, t } = useI18n()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  // Close on a click outside the menu and on Escape
  useEffect(() => {
    if (!open) return

    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }

    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const themeLabels: Record<Theme, string> = { light: t.themeLight, dark: t.themeDark }

  return (
    <div ref={rootRef} className={compact ? 'side-rail-footer' : 'side-panel-footer'}>
      {open && (
        <div
          id="settings-menu"
          className={compact ? 'settings-menu settings-menu-beside' : 'settings-menu'}
          role="group"
          aria-label={t.settings}
        >
          <Choice
            id="settings-theme"
            title={t.theme}
            value={theme}
            options={THEMES.map(({ value, icon: Icon }) => ({
              value,
              label: (
                <>
                  <Icon size={15} stroke={1.75} />
                  {themeLabels[value]}
                </>
              ),
            }))}
            onChange={onThemeChange}
          />
          <Choice id="settings-language" title={t.language} value={lang} options={LANGUAGES} onChange={setLang} />
        </div>
      )}

      {compact ? (
        <button
          type="button"
          className="rail-item"
          aria-expanded={open}
          aria-controls="settings-menu"
          aria-label={t.settings}
          title={t.settings}
          onClick={() => setOpen(!open)}
        >
          <IconSettings size={18} stroke={1.75} />
        </button>
      ) : (
        <button
          type="button"
          className="menu-item"
          aria-expanded={open}
          aria-controls="settings-menu"
          onClick={() => setOpen(!open)}
        >
          <span className="flex items-center gap-2.5">
            <IconSettings size={17} stroke={1.75} className="shrink-0" />
            {t.settings}
          </span>
          <IconChevronUp
            size={15}
            stroke={1.75}
            className={`text-text-tertiary transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </button>
      )}
    </div>
  )
}
