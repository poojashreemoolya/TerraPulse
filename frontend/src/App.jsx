import { useState } from 'react'
import { LayoutDashboard, MessageSquarePlus } from 'lucide-react'
import CommunityReportsPage from './pages/CommunityReportsPage'
import DashboardPage from './pages/DashboardPage'

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
  { id: 'reports', label: 'Community Reports', Icon: MessageSquarePlus },
]

function App() {
  const [activePage, setActivePage] = useState('dashboard')
  const [dashboardRefreshKey, setDashboardRefreshKey] = useState(0)

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-teal-700 text-sm font-bold text-white">
              TP
            </span>
            <div>
              <span className="text-lg font-bold tracking-tight text-slate-900">
                TerraPulse
              </span>
              <p className="text-xs text-slate-500">
                Hyperlocal Climate Intelligence
              </p>
            </div>
          </div>

          <nav aria-label="Primary navigation" className="flex flex-wrap items-center gap-2">
            {NAV_ITEMS.map(({ id, label, Icon }) => {
              const isActive = activePage === id
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActivePage(id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition ${
                    isActive
                      ? 'bg-teal-700 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </button>
              )
            })}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {activePage === 'dashboard' ? (
          <DashboardPage
            onNavigateToReports={() => setActivePage('reports')}
            refreshTrigger={dashboardRefreshKey}
          />
        ) : (
          <CommunityReportsPage
            onReportCreated={() => setDashboardRefreshKey((count) => count + 1)}
          />
        )}
      </main>
    </div>
  )
}

export default App
