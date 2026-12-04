import { useEffect } from 'react'
import { AppShell } from './components/layout/AppShell'
import { DashboardPage } from './pages/DashboardPage'
import { ModulePage } from './pages/ModulePage'
import { NAV_ITEMS, useRoute } from './navigation'

function App() {
  const route = useRoute()

  useEffect(() => {
    const label = NAV_ITEMS.find((item) => item.id === route).label
    document.title = `${label} · TerraPulse`
    window.scrollTo({ top: 0 })
  }, [route])

  return (
    <AppShell activeRoute={route}>
      {route === 'dashboard' ? <DashboardPage /> : <ModulePage moduleId={route} />}
    </AppShell>
  )
}

export default App
