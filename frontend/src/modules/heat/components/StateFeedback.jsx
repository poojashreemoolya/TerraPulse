import { AlertTriangle, RefreshCw, WifiOff } from 'lucide-react'

export function HeatLoadingState() {
  return (
    <div aria-busy="true" aria-live="polite" className="space-y-4">
      <div className="animate-pulse rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <div className="h-4 w-36 rounded bg-slate-200" />
            <div className="h-8 w-52 rounded bg-slate-200" />
            <div className="h-4 w-72 max-w-full rounded bg-slate-100" />
          </div>
          <div className="h-20 w-28 rounded-2xl bg-slate-200" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, idx) => (
          <div
            key={idx}
            className="animate-pulse rounded-2xl border border-slate-200 bg-white p-4"
          >
            <div className="h-3.5 w-24 rounded bg-slate-200" />
            <div className="mt-3 h-7 w-20 rounded bg-slate-200" />
            <div className="mt-2 h-3 w-28 rounded bg-slate-100" />
          </div>
        ))}
      </div>
    </div>
  )
}

export function HeatErrorState({ errorMessage, onRetry }) {
  return (
    <section
      role="alert"
      className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-rose-950"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <WifiOff className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          <div>
            <h3 className="text-base font-semibold">Unable to load live weather data</h3>
            <p className="mt-1 text-sm text-rose-800">{errorMessage}</p>
            <p className="mt-2 text-xs text-rose-700">
              TerraPulse never displays mock or cached fallback readings when the live feed fails.
            </p>
          </div>
        </div>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-rose-700 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-rose-800"
          >
            <RefreshCw className="h-4 w-4" />
            <span>Retry</span>
          </button>
        )}
      </div>
    </section>
  )
}

export function HeatUnavailableBanner({ reason }) {
  return (
    <section
      role="status"
      className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-950"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
        <div>
          <h3 className="text-base font-semibold">Heat-risk score unavailable</h3>
          <p className="mt-1 text-sm text-amber-900">
            {reason ||
              'The weather API returned incomplete temperature fields, so a risk score could not be computed reliably.'}
          </p>
        </div>
      </div>
    </section>
  )
}
