import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import { ChevronDown, ChevronUp, Flame } from 'lucide-react'
import { HEAT_MAP_RISK_COLORS } from '../heatMapConfig'

const ORDERED_HEAT_TIERS = ['very-high', 'high', 'moderate', 'low']

export function HeatMapLegend() {
  const legendRef = useRef(null)
  const [collapsed, setCollapsed] = useState(false)

  useEffect(() => {
    if (!legendRef.current) return
    L.DomEvent.disableClickPropagation(legendRef.current)
    L.DomEvent.disableScrollPropagation(legendRef.current)
  }, [])

  return (
    <div
      ref={legendRef}
      data-heat-legend="true"
      style={{ pointerEvents: 'auto' }}
      className="pointer-events-auto absolute bottom-3 left-3 z-[1000]"
    >
      <div className="w-56 rounded-xl border border-slate-200/90 bg-white/95 shadow-lg backdrop-blur-md">
        <button
          type="button"
          onClick={() => setCollapsed((prev) => !prev)}
          className="flex w-full items-center justify-between px-3 py-2 text-left"
        >
          <div className="flex items-center gap-1.5">
            <Flame className="h-3.5 w-3.5 text-amber-600" />
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-800">
              Heat Risk Legend
            </span>
          </div>
          {collapsed ? (
            <ChevronUp className="h-3.5 w-3.5 text-slate-500" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
          )}
        </button>

        {!collapsed && (
          <div className="border-t border-slate-100 px-3 pt-2 pb-2.5">
            <ul className="space-y-1.5">
              {ORDERED_HEAT_TIERS.map((key) => {
                const item = HEAT_MAP_RISK_COLORS[key]
                return (
                  <li
                    key={key}
                    className="flex items-center justify-between text-xs text-slate-700"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-block h-3 w-3 rounded-full border border-white shadow-sm"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="font-medium">{item.label}</span>
                    </div>
                    <span className="text-[10px] text-slate-400">{item.range}</span>
                  </li>
                )
              })}
            </ul>

            <div className="mt-2.5 space-y-1 border-t border-slate-100 pt-2 text-[11px] text-slate-600">
              <div className="flex items-center gap-2">
                <span className="inline-block h-3 w-3 rounded-full border-2 border-slate-900 bg-amber-500" />
                <span>Active heat monitor zone</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-block h-2.5 w-2.5 rounded-full border border-white bg-amber-600 shadow-2xs" />
                <span>Reference pin (click to load)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-block h-3 w-3 rounded-full border-2 border-white bg-sky-700 ring-2 ring-sky-300" />
                <span>Your GPS location</span>
              </div>
            </div>

            <div className="mt-2 rounded-md bg-amber-50 px-2 py-1 text-[10px] font-medium text-amber-900">
              Live Open-Meteo heuristic (0–100)
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
