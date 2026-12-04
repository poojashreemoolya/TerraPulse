import { Flame, Leaf } from 'lucide-react'
import { HeatIntelligencePage } from './modules/heat/HeatIntelligencePage'

function App() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
              <Leaf className="h-5 w-5" />
            </div>
            <div>
              <span className="block text-base font-extrabold tracking-tight text-slate-900">
                TerraPulse
              </span>
              <span className="block text-xs text-slate-500">
                Hyperlocal Climate Intelligence
              </span>
            </div>
          </div>

          <nav aria-label="Active module" className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1.5 text-xs font-semibold text-amber-900 ring-1 ring-amber-300">
              <Flame className="h-3.5 w-3.5 text-amber-700" />
              <span>Heat Intelligence</span>
            </span>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        <HeatIntelligencePage />
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-1 px-4 py-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>TerraPulse — Heat Exposure &amp; Preventive Guidance</span>
          <span>Live weather source: Open-Meteo via TerraPulse Flask API</span>
        </div>
      </footer>
    </div>
  )
}

export default App
