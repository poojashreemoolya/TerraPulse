import { useState } from 'react'
import { ChevronDown, ChevronUp, SlidersHorizontal } from 'lucide-react'
import { HEAT_RISK_LEVELS, HEAT_RISK_METHODOLOGY } from '../heatRiskEngine'

export function RiskBreakdownPanel({ assessment }) {
  const [showMethodology, setShowMethodology] = useState(false)

  return (
    <section
      aria-label="Heat-risk score explanation and methodology"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <SlidersHorizontal className="h-4 w-4 text-amber-600" />
            <span>Why This Score? (Factor Breakdown)</span>
          </h3>
          <p className="mt-1 text-xs text-slate-600">
            Each factor below shows how live readings contribute to the 0–100 heuristic score.
          </p>
        </div>

        {assessment?.status === 'ready' && assessment.confidence === 'partial' && (
          <span className="shrink-0 rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900">
            Normalized ({assessment.rawScore}/{assessment.availableMaxWeight} pts)
          </span>
        )}
      </div>

      {assessment?.status === 'ready' ? (
        <div className="mt-4 space-y-3.5">
          {assessment.factors.map((factor) => {
            const percentage =
              factor.available && factor.maxPoints > 0
                ? Math.round((factor.points / factor.maxPoints) * 100)
                : 0

            return (
              <div
                key={factor.key}
                className="rounded-xl border border-slate-100 bg-slate-50/70 p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <div className="font-semibold text-slate-800">
                    {factor.label}
                    {factor.measuredValue !== null ? (
                      <span className="ml-2 font-normal text-slate-500">
                        ({factor.measuredValue} {factor.unit})
                      </span>
                    ) : (
                      <span className="ml-2 font-normal text-amber-700">(Unavailable)</span>
                    )}
                  </div>
                  <div className="font-bold tabular-nums text-slate-900">
                    {factor.available ? `${factor.points} / ${factor.maxPoints} pts` : 'Excluded'}
                  </div>
                </div>

                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className={`h-full rounded-full transition-all ${
                      factor.available ? 'bg-amber-500' : 'bg-slate-300'
                    }`}
                    style={{ width: `${percentage}%` }}
                  />
                </div>

                <p className="mt-1.5 text-xs text-slate-600">{factor.explanation}</p>
              </div>
            )
          })}
        </div>
      ) : (
        <p className="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
          Factor breakdown is hidden until required temperature readings are available.
        </p>
      )}

      <div className="mt-5 border-t border-slate-100 pt-4">
        <button
          type="button"
          onClick={() => setShowMethodology((prev) => !prev)}
          aria-expanded={showMethodology}
          className="flex w-full items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-left text-sm font-semibold text-slate-800 transition hover:bg-slate-100"
        >
          <span>Methodology, Thresholds &amp; Limitations</span>
          {showMethodology ? (
            <ChevronUp className="h-4 w-4 text-slate-500" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-500" />
          )}
        </button>

        {showMethodology && (
          <div className="mt-3 space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 text-xs text-slate-700">
            <p className="font-semibold text-amber-900">{HEAT_RISK_METHODOLOGY.disclaimer}</p>

            <div className="space-y-2">
              <h4 className="font-semibold uppercase tracking-wide text-slate-600">
                Weights &amp; Thresholds
              </h4>
              <ul className="space-y-2">
                {HEAT_RISK_METHODOLOGY.weights.map((item) => (
                  <li key={item.key} className="rounded-lg bg-white p-2.5 ring-1 ring-slate-200/80">
                    <div className="font-semibold text-slate-900">
                      {item.label} — up to {item.maxPoints} pts
                    </div>
                    <div className="mt-0.5 text-slate-600">Threshold: {item.thresholdText}</div>
                    <div className="mt-0.5 text-slate-500">Assumption: {item.assumption}</div>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h4 className="font-semibold uppercase tracking-wide text-slate-600">Risk Tiers</h4>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {HEAT_RISK_LEVELS.map((tier) => (
                  <span
                    key={tier.id}
                    className="rounded-lg bg-white px-2.5 py-1 font-medium text-slate-800 ring-1 ring-slate-200"
                  >
                    {tier.label}: {tier.min}–{tier.max}
                  </span>
                ))}
              </div>
            </div>

            <div>
              <h4 className="font-semibold uppercase tracking-wide text-slate-600">
                Missing-Data Policy
              </h4>
              <p className="mt-1 text-slate-600">{HEAT_RISK_METHODOLOGY.missingDataPolicy}</p>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
