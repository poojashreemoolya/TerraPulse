import { AQI_STANDARDS, getAqiProgress } from '../airQualityCategories'

export function AqiGauge({ standard, value, category }) {
  const def = AQI_STANDARDS[standard] || AQI_STANDARDS.us
  const hasValue = typeof value === 'number' && Number.isFinite(value)
  const radius = 72
  const stroke = 12
  const circumference = 2 * Math.PI * radius
  const progress = hasValue ? getAqiProgress(standard, value) : 0
  const dashOffset = circumference * (1 - progress)
  const color = category?.color || '#94a3b8'

  return (
    <div className="flex flex-col items-center justify-center gap-3">
      <div className="relative h-44 w-44">
        <svg viewBox="0 0 180 180" className="h-full w-full -rotate-90">
          <circle
            cx="90"
            cy="90"
            r={radius}
            fill="none"
            stroke="#e2e8f0"
            strokeWidth={stroke}
          />
          <circle
            cx="90"
            cy="90"
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-all duration-700 ease-out"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            {def.label}
          </span>
          <span
            className={`mt-1 text-4xl font-extrabold tabular-nums ${
              hasValue ? 'text-slate-900' : 'text-slate-400'
            }`}
          >
            {hasValue ? Math.round(value) : '—'}
          </span>
          <span className="mt-1 text-xs font-medium text-slate-500">
            {hasValue ? (category?.label || '') : 'Unavailable'}
          </span>
        </div>
      </div>

      {category && hasValue && (
        <span
          className="inline-flex items-center rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide text-white"
          style={{ backgroundColor: color }}
        >
          {category.label}
        </span>
      )}
    </div>
  )
}
