import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { fetchStats } from './api.ts'
import { scopeKey, useAssistantScope } from './assistant.ts'
import { Assistant } from './components/Assistant.tsx'
import { SidePanel, SideRail } from './components/SidePanel.tsx'
import { useCurrentPage, useOpenAlert, useOpenIncident, useOpenReport, type PageId } from './pages/index.ts'
import { AlertDetailPage } from './pages/AlertDetailPage.tsx'
import { AlertsPage } from './pages/AlertsPage.tsx'
import { DashboardPage } from './pages/DashboardPage.tsx'
import { DetectionPage } from './pages/DetectionPage.tsx'
import { IncidentDetailPage } from './pages/IncidentDetailPage.tsx'
import { IncidentsPage } from './pages/IncidentsPage.tsx'
import { JournalPage } from './pages/JournalPage.tsx'
import { ReportPage } from './pages/ReportPage.tsx'
import { ReportsPage } from './pages/ReportsPage.tsx'
import { SettingsPage } from './pages/SettingsPage.tsx'
import { useTheme } from './theme.ts'
import { useMediaQuery } from './useMediaQuery.ts'

const REFRESH_MS = 5000

// Same width as the breakpoint used in index.css for the side panel
const WIDE_SCREEN = '(min-width: 768px)'

// The assistant stays open or closed, as it was left, from one page to the next
let assistantLeftOpen = false

// The frame of the application: the menu, beside it the page picked in the menu, and beside the page the assistant
// when it is open
export default function App() {
  // Keeps the theme chosen on the Settings page applied to the page
  useTheme()
  const current = useCurrentPage()
  const openAlert = useOpenAlert()
  const openIncident = useOpenIncident()
  const openReport = useOpenReport()
  // The item open over the list of the page shown: an alert, an incident, a report
  const openItems: Partial<Record<PageId, number | null>> = { alerts: openAlert, incidents: openIncident, reports: openReport }
  const openItem = openItems[current.id] ?? null

  // Opening an item shows the top of its page; closing it returns to where the list was.
  // The place is noted while the list is shown: once an item opens, the list is hidden and the page is shorter.
  const listScroll = useRef(0)
  useEffect(() => {
    if (openItem !== null) {
      window.scrollTo({ top: 0 })
      return
    }
    window.scrollTo({ top: listScroll.current })
    const note = () => {
      listScroll.current = window.scrollY
    }
    window.addEventListener('scroll', note, { passive: true })
    return () => window.removeEventListener('scroll', note)
  }, [openItem])

  // On a wide screen the side panel sits beside the content and starts open.
  // On a narrow one it covers the page, so it starts closed. Each layout keeps its own state.
  const wide = useMediaQuery(WIDE_SCREEN)
  const [dockedOpen, setDockedOpen] = useState(true)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const panelOpen = wide ? dockedOpen : drawerOpen
  const setPanelOpen = wide ? setDockedOpen : setDrawerOpen

  // The counts shown in the menu and at the top of the alerts page
  const stats = useQuery({ queryKey: ['stats'], queryFn: fetchStats, refetchInterval: REFRESH_MS })

  // The assistant, about what the page shows (assistant.ts); the key at the bottom of the menu opens and closes it
  const [assistantOpen, setAssistantOpen] = useState(assistantLeftOpen)
  const scope = useAssistantScope()
  function showAssistant(next: boolean) {
    assistantLeftOpen = next
    setAssistantOpen(next)
  }

  return (
    // Three columns: the menu over the whole height of the window, the page, and the assistant when it is open.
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
          assistantOpen={assistantOpen}
          onAssistant={() => showAssistant(!assistantOpen)}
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
            assistantOpen={assistantOpen}
            onAssistant={() => {
              showAssistant(!assistantOpen)
              setDrawerOpen(false)
            }}
          />
        </>
      )}

      <main className="min-w-0 flex-1 space-y-3 p-3">
        {current.id === 'alerts' && (
          <>
            {/* Hidden rather than removed while an alert is open, so its filters and its page are kept */}
            <div className="space-y-3" hidden={openAlert !== null}>
              <AlertsPage stats={stats.data} refreshMs={REFRESH_MS} />
            </div>
            {openAlert !== null && <AlertDetailPage key={openAlert} alertId={openAlert} />}
          </>
        )}
        {current.id === 'incidents' && (
          <>
            <div className="space-y-3" hidden={openIncident !== null}>
              <IncidentsPage />
            </div>
            {openIncident !== null && <IncidentDetailPage key={openIncident} incidentId={openIncident} />}
          </>
        )}
        {current.id === 'reports' && (openReport !== null ? <ReportPage key={openReport} reportId={openReport} /> : <ReportsPage />)}
        {current.id === 'dashboard' && <DashboardPage />}
        {current.id === 'detection' && <DetectionPage />}
        {current.id === 'journal' && <JournalPage />}
        {current.id === 'settings' && <SettingsPage />}
      </main>

      <Assistant key={scopeKey(scope)} scope={scope} open={assistantOpen} onClose={() => showAssistant(false)} />
    </div>
  )
}
