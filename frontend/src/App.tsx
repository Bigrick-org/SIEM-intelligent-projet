import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { fetchStats } from './api.ts'
import { SidePanel } from './components/SidePanel.tsx'
import { TopBar } from './components/TopBar.tsx'
import { useCurrentPage } from './pages/index.ts'
import { AlertsPage } from './pages/AlertsPage.tsx'
import { PlaceholderPage } from './pages/PlaceholderPage.tsx'
import { useTheme } from './theme.ts'
import { useMediaQuery } from './useMediaQuery.ts'

const REFRESH_MS = 5000

// Same width as the breakpoint used in index.css for the side panel
const WIDE_SCREEN = '(min-width: 768px)'

// The frame of the application: top bar, menu, and the page picked in the menu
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

  // Also tells the top bar whether the API answers
  const stats = useQuery({ queryKey: ['stats'], queryFn: fetchStats, refetchInterval: REFRESH_MS })

  return (
    <div className="min-h-screen">
      <TopBar online={!stats.isError} panelOpen={panelOpen} onTogglePanel={() => setPanelOpen(!panelOpen)} />

      <div className="flex items-start gap-3 p-3">
        {panelOpen && (
          <>
            <div className="side-backdrop md:hidden" onClick={() => setPanelOpen(false)} />
            <SidePanel
              current={current}
              onNavigate={() => setDrawerOpen(false)}
              alertCount={stats.data?.total}
              theme={theme}
              onThemeChange={setTheme}
            />
          </>
        )}

        <main className="min-w-0 flex-1 space-y-3">
          {current.id === 'alerts' ? (
            <AlertsPage stats={stats.data} refreshMs={REFRESH_MS} />
          ) : (
            <PlaceholderPage key={current.id} page={current} />
          )}
        </main>
      </div>
    </div>
  )
}
