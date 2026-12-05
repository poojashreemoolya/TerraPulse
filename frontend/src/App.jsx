import { useState } from 'react'
import {
  Droplets,
  Flame,
  LayoutDashboard,
  Leaf,
  MessageSquarePlus,
  Wind,
} from 'lucide-react'
import { HeatIntelligencePage } from './modules/heat/HeatIntelligencePage'
import { AirQualityPage } from './modules/air-quality/AirQualityPage'
import FloodIntelligencePage from './modules/flood/FloodIntelligencePage'
import DashboardPage from './pages/DashboardPage'
import CommunityReportsPage from './pages/CommunityReportsPage'
import LandingPage from './pages/LandingPage'

const MODULES = [
  {
    id: 'heat',
    label: 'Heat Intelligence',
    Icon: Flame,
    activeClasses: 'bg-amber-100 text-amber-900 ring-amber-300',
    activeIconClasses: 'text-amber-700',
  },
  {
    id: 'flood',
    label: 'Flood Intelligence',
    Icon: Droplets,
    activeClasses: 'bg-sky-100 text-sky-900 ring-sky-300',
    activeIconClasses: 'text-sky-700',
  },
  {
    id: 'air',
    label: 'Air Quality',
    Icon: Wind,
    activeClasses: 'bg-purple-100 text-purple-900 ring-purple-300',
    activeIconClasses: 'text-purple-700',
  },
  {
    id: 'dashboard',
    label: 'Dashboard',
    Icon: LayoutDashboard,
    activeClasses: 'bg-teal-100 text-teal-900 ring-teal-300',
    activeIconClasses: 'text-teal-700',
  },
  {
    id: 'reports',
    label: 'Community Reports',
    Icon: MessageSquarePlus,
    activeClasses: 'bg-teal-100 text-teal-900 ring-teal-300',
    activeIconClasses: 'text-teal-700',
  },
]

function App() {
  const [activeModule, setActiveModule] = useState('home')
  const [dashboardRefreshKey, setDashboardRefreshKey] = useState(0)

  if (activeModule === 'home') {
    return <LandingPage onNavigate={setActiveModule} />
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background text-foreground">
      <header className="sticky top-0 z-[1000] border-b border-border bg-surface/90 backdrop-blur">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={() => setActiveModule('home')}
            aria-label="Go to TerraPulse home"
            className="flex items-center gap-2.5 rounded-xl text-left transition hover:opacity-80"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm shadow-primary/30">
              <Leaf className="h-5 w-5" />
            </div>
            <div>
              <span className="block text-base font-extrabold tracking-tight text-foreground">
                TerraPulse
              </span>
              <span className="block text-xs text-muted-foreground">
                Hyperlocal Climate Intelligence
              </span>
            </div>
          </button>

          <nav
            aria-label="Climate modules"
            className="flex flex-wrap items-center gap-2"
          >
            {MODULES.map(({ id, label, Icon, activeClasses, activeIconClasses }) => {
              const isActive = activeModule === id
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setActiveModule(id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition ${
                    isActive
                      ? activeClasses
                      : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <Icon
                    className={`h-3.5 w-3.5 ${
                      isActive ? activeIconClasses : 'text-slate-500'
                    }`}
                  />
                  <span>{label}</span>
                </button>
              )
            })}
          </nav>
        </div>
      </header>

      {activeModule === 'heat' && (
        <main className="mx-auto w-full max-w-6xl flex-1 overflow-y-auto px-4 py-6 sm:px-6 sm:py-8">
          <HeatIntelligencePage />
        </main>
      )}

      {activeModule === 'flood' && (
        <main className="mx-auto flex w-full max-w-[1600px] flex-1 overflow-hidden p-3 sm:p-4">
          <FloodIntelligencePage />
        </main>
      )}

      {activeModule === 'air' && (
        <main className="mx-auto w-full max-w-6xl flex-1 overflow-y-auto px-4 py-6 sm:px-6 sm:py-8">
          <AirQualityPage />
        </main>
      )}

      {activeModule === 'dashboard' && (
        <main className="mx-auto w-full max-w-6xl flex-1 overflow-y-auto px-4 py-6 sm:px-6 sm:py-8">
          <DashboardPage
            onNavigateToReports={() => setActiveModule('reports')}
            refreshTrigger={dashboardRefreshKey}
          />
        </main>
      )}

      {activeModule === 'reports' && (
        <main className="mx-auto w-full max-w-6xl flex-1 overflow-y-auto px-4 py-6 sm:px-6 sm:py-8">
          <CommunityReportsPage
            onReportCreated={() =>
              setDashboardRefreshKey((count) => count + 1)
            }
          />
        </main>
      )}

      <footer className="border-t border-border bg-surface">
        <div className="mx-auto flex max-w-[1600px] flex-col gap-1 px-4 py-3 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>TerraPulse — Hyperlocal Climate Intelligence</span>
          <span>Live weather source: Open-Meteo via TerraPulse Flask API</span>
        </div>
      </footer>
    </div>
  )
}

export default App
