import { Activity, Cloud, Droplets, Wind } from 'lucide-react'

const POLLUTANT_META = [
  { key: 'pm2_5', label: 'PM2.5', unitKey: 'pm2_5', icon: Droplets, accent: 'text-indigo-600 bg-indigo-50', note: 'Fine particles ≤2.5 µm' },
  { key: 'pm10', label: 'PM10', unitKey: 'pm10', icon: Cloud, accent: 'text-sky-600 bg-sky-50', note: 'Particles ≤10 µm' },
  { key: 'carbon_monoxide', label: 'Carbon monoxide (CO)', unitKey: 'carbon_monoxide', icon: Activity, accent: 'text-rose-600 bg-rose-50', note: 'Combustion gas' },
  { key: 'nitrogen_dioxide', label: 'Nitrogen dioxide (NO₂)', unitKey: 'nitrogen_dioxide', icon: Wind, accent: 'text-amber-600 bg-amber-50', note: 'Traffic-related gas' },
  { key: 'ozone', label: 'Ozone (O₃)', unitKey: 'ozone', icon: Cloud, accent: 'text-emerald-600 bg-emerald-50', note: 'Photochemical oxidant' },
  { key: 'sulphur_dioxide', label: 'Sulphur dioxide (SO₂)', unitKey: 'sulphur_dioxide', icon: Activity, accent: 'text-purple-600 bg-purple-50', note: 'Industrial/combustion gas' },
]

function formatValue(value, unit) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return { text: 'Unavailable', available: false }
  }
  const rounded = Math.abs(value) >= 100 ? Math.round(value) : Math.round(value * 10) / 10
  return { text: `${rounded}${unit ? ` ${unit}` : ''}`, available: true }
}

export function PollutantCards({ current, units = {} }) {
  if (!current) return null

  return (
    <section aria-label="Pollutant measurements">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-600">
          Individual Pollutants
        </h3>
        {current.time && (
          <span className="text-xs text-slate-500">Observation time: {current.time}</span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {POLLUTANT_META.map((meta) => {
          const Icon = meta.icon
          const value = current[meta.key]
          const unit = units[meta.unitKey] || ''
          const formatted = formatValue(value, unit)
          return (
            <article
              key={meta.key}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs transition hover:border-slate-300"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">{meta.label}</span>
                <span className={`rounded-lg p-1.5 ${meta.accent}`}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>

              <p
                className={`mt-2.5 text-xl font-bold tracking-tight ${
                  formatted.available ? 'text-slate-900' : 'text-slate-400'
                }`}
              >
                {formatted.text}
              </p>

              <p className="mt-1 text-xs text-slate-500">{meta.note}</p>
            </article>
          )
        })}
      </div>
    </section>
  )
}
