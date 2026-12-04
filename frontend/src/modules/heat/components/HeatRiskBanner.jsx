import { AlertCircle, Flame, Info, ShieldAlert } from 'lucide-react'

const LEVEL_STYLES = {
  low: {
    container: 'border-emerald-200 bg-emerald-50/70 text-emerald-950',
    badge: 'bg-emerald-600 text-white',
    scoreBox: 'border-emerald-200 bg-white text-emerald-700',
    bar: 'bg-emerald-500',
  },
  moderate: {
    container: 'border-amber-200 bg-amber-50/70 text-amber-950',
    badge: 'bg-amber-600 text-white',
    scoreBox: 'border-amber-200 bg-white text-amber-700',
    bar: 'bg-amber-500',
  },
  high: {
    container: 'border-orange-200 bg-orange-50/80 text-orange-950',
    badge: 'bg-orange-600 text-white',
    scoreBox: 'border-orange-200 bg-white text-orange-700',
    bar: 'bg-orange-500',
  },
  'very-high': {
    container: 'border-rose-300 bg-rose-50/90 text-rose-950',
    badge: 'bg-rose-600 text-white',
    scoreBox: 'border-rose-200 bg-white text-rose-700',
    bar: 'bg-rose-600',
  },
}

export function HeatRiskBanner({ assessment }) {
  if (!assessment || assessment.status !== 'ready') {
    return null
  }

  const theme = LEVEL_STYLES[assessment.level.id] || LEVEL_STYLES.moderate

  return (
    <section
      aria-label="Heat-risk assessment summary"
      className={`rounded-2xl border p-5 shadow-xs sm:p-6 ${theme.container}`}
    >
      <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide ${theme.badge}`}
            >
              {assessment.level.id === 'very-high' ? (
                <ShieldAlert className="h-3.5 w-3.5" />
              ) : (
                <Flame className="h-3.5 w-3.5" />
              )}
              <span>{assessment.level.label} Heat Risk</span>
            </span>

            {assessment.confidence === 'partial' && (
              <span className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-white/90 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                <AlertCircle className="h-3.5 w-3.5 text-amber-600" />
                <span>
                  Partial inputs (missing: {assessment.missingOptionalFields.join(', ')})
                </span>
              </span>
            )}
          </div>

          <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
            {assessment.level.summary}
          </h2>

          <p className="text-sm opacity-90">
            <span className="font-semibold">Primary contributor:</span> {assessment.primaryDriver}
          </p>
        </div>

        <div
          className={`flex shrink-0 flex-col items-center justify-center rounded-2xl border px-6 py-4 text-center shadow-2xs ${theme.scoreBox}`}
        >
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Heuristic Score
          </span>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-4xl font-extrabold tabular-nums">{assessment.score}</span>
            <span className="text-sm font-semibold text-slate-400">/ 100</span>
          </div>
          <div className="mt-2 h-1.5 w-24 overflow-hidden rounded-full bg-slate-200">
            <div
              className={`h-full rounded-full transition-all ${theme.bar}`}
              style={{ width: `${assessment.score}%` }}
            />
          </div>
        </div>
      </div>

      <div className="mt-4 flex items-start gap-2 rounded-xl border border-black/10 bg-white/75 px-3.5 py-2.5 text-xs text-slate-700">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
        <p>
          <span className="font-semibold">Explainable Heuristic Indicator:</span> Computed live
          from temperature, apparent temperature, relative humidity, and wind speed using
          documented threshold weights. Not clinically or scientifically validated (not an official
          WBGT or medical heat-stress index).
        </p>
      </div>
    </section>
  )
}
