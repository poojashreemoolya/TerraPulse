import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import { ChevronDown, ChevronUp, Info } from 'lucide-react'
import { SEVERITY_CONFIG } from '../../data/floodSampleData'

const ORDERED_SEVERITIES = ['critical', 'high', 'moderate', 'low']

export default function MapLegend() {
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
            <span className="text-xs font-semibold tracking-wide text-slate-800 uppercase">
              Flood Risk Legend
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
              {ORDERED_SEVERITIES.map((key) => {
                const item = SEVERITY_CONFIG[key]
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
                      <span className="font-medium">{item.label} Risk</span>
                    </div>
                    <span className="text-[10px] text-slate-400">
                      {key === 'critical'
                        ? '80–100'
                        : key === 'high'
                          ? '60–79'
                          : key === 'moderate'
                            ? '35–59'
                            : '0–34'}
                    </span>
                  </li>
                )
              })}
            </ul>

            <div className="mt-2.5 space-y-1 border-t border-slate-100 pt-2 text-[11px] text-slate-600">
              <div className="flex items-center gap-2">
                <span className="inline-block h-3 w-3 rounded-full border-2 border-dashed border-sky-600 bg-sky-100" />
                <span>Waterlogging hotspot</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-block h-3 w-3 rounded-full border-2 border-white bg-sky-600 ring-2 ring-sky-300" />
                <span>Your location / inspected point</span>
              </div>
            </div>

            <div className="mt-2.5 space-y-1 border-t border-slate-100 pt-2 text-[11px] text-slate-600">
              <div className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
                Water Bodies (OSM)
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-block h-0.5 w-3.5 rounded-full bg-sky-600" />
                <span>River / Waterway</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-block h-0.5 w-3.5 rounded-full bg-teal-700" />
                <span>Coastline / Estuary</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-block h-3 w-3 rounded-xs border border-sky-600 bg-sky-300/60" />
                <span>Lake / Water body</span>
              </div>
            </div>

            <div className="mt-2.5 space-y-1 border-t border-slate-100 pt-2 text-[11px] text-slate-600">
              <div className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
                Rainfall Forecast (Live)
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-block h-3 w-3 rounded-full bg-emerald-500" />
                <span>Light (&lt; 2 mm/h)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-block h-3 w-3 rounded-full bg-amber-500" />
                <span>Moderate (2–10 mm/h)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-block h-3 w-3 rounded-full bg-orange-500" />
                <span>Heavy (10–30 mm/h)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-block h-3 w-3 rounded-full bg-rose-600" />
                <span>Extreme (&gt; 30 mm/h)</span>
              </div>
            </div>

            <div className="mt-2 flex items-center gap-1 rounded-md bg-amber-50 px-2 py-1 text-[10px] font-medium text-amber-800">
              <Info className="h-3 w-3 shrink-0" />
              <span>Markers show Stage 1 sample data</span>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
