import { CheckCircle2, Info, ShieldAlert } from 'lucide-react'

const PRIORITY_STYLES = {
  urgent: {
    card: 'border-rose-200 bg-rose-50/70',
    badge: 'bg-rose-600 text-white',
    label: 'Urgent',
  },
  high: {
    card: 'border-orange-200 bg-orange-50/60',
    badge: 'bg-orange-600 text-white',
    label: 'High',
  },
  moderate: {
    card: 'border-amber-200 bg-amber-50/60',
    badge: 'bg-amber-600 text-white',
    label: 'Moderate',
  },
  low: {
    card: 'border-emerald-200 bg-emerald-50/50',
    badge: 'bg-emerald-600 text-white',
    label: 'Preventive',
  },
  info: {
    card: 'border-sky-200 bg-sky-50/60',
    badge: 'bg-sky-600 text-white',
    label: 'Advisory',
  },
}

export function SafetyRecommendations({ recommendations }) {
  return (
    <section
      aria-label="Heat-safety recommendations"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <ShieldAlert className="h-4 w-4 text-emerald-600" />
            <span>Practical Heat-Safety Recommendations</span>
          </h3>
          <p className="mt-1 text-xs text-slate-600">
            Preventive actions tailored to the live weather conditions shown above.
          </p>
        </div>
      </div>

      <ul className="mt-4 space-y-3">
        {recommendations.map((item) => {
          const style = PRIORITY_STYLES[item.priority] || PRIORITY_STYLES.info
          return (
            <li key={item.id} className={`rounded-xl border p-3.5 ${style.card}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                  {item.priority === 'low' ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <Info className="h-4 w-4 shrink-0 text-slate-700" />
                  )}
                  <span>{item.title}</span>
                </span>

                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${style.badge}`}
                >
                  {style.label}
                </span>
              </div>

              <p className="mt-1.5 text-xs leading-relaxed text-slate-700">{item.detail}</p>

              {item.trigger && (
                <p className="mt-2 text-[11px] font-medium text-slate-500">
                  Triggered by: {item.trigger}
                </p>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
