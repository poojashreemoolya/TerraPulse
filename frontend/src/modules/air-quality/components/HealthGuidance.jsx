import { HeartPulse, Info, ShieldAlert } from 'lucide-react'

export function HealthGuidance({ category, standardLabel }) {
  if (!category) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <HeartPulse className="h-4 w-4 text-purple-600" />
          <span>Health Guidance</span>
        </h3>
        <p className="mt-2 text-sm text-slate-600">
          Health guidance will appear once an AQI value is available.
        </p>
      </section>
    )
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <HeartPulse className="h-4 w-4 text-purple-600" />
            <span>Health Guidance</span>
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Based on the {standardLabel} category: {category.label}
          </p>
        </div>
        <span
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide text-white"
          style={{ backgroundColor: category.color }}
        >
          {category.id === 'good' ? (
            <Info className="h-3.5 w-3.5" />
          ) : (
            <ShieldAlert className="h-3.5 w-3.5" />
          )}
          {category.label}
        </span>
      </div>

      <p className="mt-3 text-sm leading-relaxed text-slate-700">{category.guidance}</p>

      <p className="mt-3 text-xs text-slate-500">
        Guidance is general public-health information tied to the modelled AQI category, not
        medical advice.
      </p>
    </section>
  )
}
