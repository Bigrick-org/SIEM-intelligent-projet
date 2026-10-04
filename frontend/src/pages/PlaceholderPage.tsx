import { useI18n } from '../i18n.ts'
import type { Page } from './index.ts'

// Shown for a page of the menu that is not built yet
export function PlaceholderPage({ page }: { page: Page }) {
  const { t } = useI18n()

  return (
    <section className="panel animate-slide-up">
      <div className="panel-header">
        <h2 className="px-1 text-[0.85rem] font-semibold">{t.pages[page.id]}</h2>
      </div>
      <div className="flex flex-col items-center gap-3 px-4 py-20 text-center">
        <page.icon size={28} stroke={1.5} className="text-text-tertiary" />
        <p className="text-[0.8rem] text-text-secondary">{t.pageNotBuilt}</p>
      </div>
    </section>
  )
}
