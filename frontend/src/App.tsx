import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { fetchStats } from './api.ts'
import { SidePanel, SideRail } from './components/SidePanel.tsx'
import { useCurrentPage } from './pages/index.ts'
import { AlertsPage } from './pages/AlertsPage.tsx'
import { PlaceholderPage } from './pages/PlaceholderPage.tsx'
import { useTheme } from './theme.ts'
import { useMediaQuery } from './useMediaQuery.ts'

const REFRESH_MS = 5000

// Same width as the breakpoint used in index.css for the side panel
const WIDE_SCREEN = '(min-width: 768px)'

// The frame of the application: the menu, and beside it the page picked in the menu
export default function App() {
  const { theme, setTheme } = useTheme()
  const current = useCurrentPage()

  // On a wide screen the side panel sits beside the content and starts open.
  // On a narrow one it covers the page, so it starts closed. Each layout keeps its own state.
  const wide = useMediaQuery(WIDE_SCREEN)
  const [dockedOpen, setDockedOpen] = useState(true)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const panelOpen = wide ? dockedOpen : drawerOpen
  const setPanelOpen = wide ? setDockedOpen : setDrawerOpen

  // The counts shown in the menu and at the top of the alerts page
  const stats = useQuery({ queryKey: ['stats'], queryFn: fetchStats, refetchInterval: REFRESH_MS })

  return (
    // Two columns: the menu over the whole height of the window, and the page.
    // Hidden, the menu leaves a narrow strip. On a narrow screen the strip stays under the menu that opens over the page.
    <div className="flex min-h-screen items-start">
      {/* The paint of the accent icons: blue glass, light at the top and deeper at the bottom.
          index.css applies it with stroke: url(#glass-blue), and each theme sets its three tones. */}
      <svg width="0" height="0" className="absolute" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id="glass-blue" gradientUnits="userSpaceOnUse" x1="0" y1="2" x2="0" y2="22">
            <stop offset="0" style={{ stopColor: 'var(--glass-icon-top)' }} />
            <stop offset="0.55" style={{ stopColor: 'var(--glass-icon-mid)' }} />
            <stop offset="1" style={{ stopColor: 'var(--glass-icon-bottom)' }} />
          </linearGradient>
        </defs>
      </svg>

      {(!panelOpen || !wide) && (
        <SideRail
          current={current}
          menuOpen={panelOpen}
          onToggle={() => setPanelOpen(!panelOpen)}
          theme={theme}
          onThemeChange={setTheme}
        />
      )}
      {panelOpen && (
        <>
          <div className="side-backdrop md:hidden" onClick={() => setPanelOpen(false)} />
          <SidePanel
            current={current}
            onNavigate={() => setDrawerOpen(false)}
            onClose={() => setPanelOpen(false)}
            alertCount={stats.data?.total}
            theme={theme}
            onThemeChange={setTheme}
          />
        </>
      )}

      <main className="min-w-0 flex-1 space-y-3 p-3">
        {current.id === 'alerts' ? (
          <AlertsPage stats={stats.data} refreshMs={REFRESH_MS} />
        ) : (
          <PlaceholderPage key={current.id} page={current} />
        )}
      </main>
    </div>
  )
}
