import { useState } from 'react'
import {
  CloudRain,
  Droplets,
  AlertTriangle,
  ShieldCheck,
  MapPin,
  Waves,
  Gauge,
  Compass,
  Loader2,
  FlaskConical,
  Radio,
} from 'lucide-react'
import { SEVERITY_CONFIG } from '../../data/floodSampleData'

function formatCoord(value) {
  return typeof value === 'number' ? value.toFixed(4) : '--'
}

export default function FloodIntelligencePanel({
  zones,
  selectedZone,
  inspectedPoint,
  liveWeather,
  weatherLoading,
  weatherError,
  onSelectZone,
}) {
  const [severityFilter, setSeverityFilter] = useState('all')

  const activeCoords = inspectedPoint || selectedZone
  const severity = selectedZone
    ? SEVERITY_CONFIG[selectedZone.severity] || SEVERITY_CONFIG.low
    : null

  const filteredZones =
    severityFilter === 'all'
      ? zones
      : zones.filter((zone) => zone.severity === severityFilter)

  const currentRain = liveWeather?.current?.rain
  const currentPrecip = liveWeather?.current?.precipitation
  const rainUnit = liveWeather?.units?.rain || 'mm'
  const temp = liveWeather?.current?.temperature_2m
  const humidity = liveWeather?.current?.relative_humidity_2m

  return (
    <aside className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      {/* Panel header */}
      <div className="border-b border-slate-100 px-4 py-3.5 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <Waves className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 sm:text-base">
                Flood Intelligence
              </h2>
              <p className="text-xs text-slate-500">
                Mangaluru Rainfall &amp; Waterlogging Monitor
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
            <FlaskConical className="h-3 w-3" />
            Stage 1 Sample Data
          </span>
        </div>
      </div>

      {/* Scrollable panel body */}
      <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
        {/* Selected location / coordinate overview */}
        <section className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-sky-600" />
                <span>
                  {inspectedPoint
                    ? inspectedPoint.source === 'geolocation'
                      ? 'Your Current Location'
                      : 'Inspected Map Coordinate'
                    : 'Selected Sample Zone'}
                </span>
              </div>
              <h3 className="mt-1 truncate text-base font-bold text-slate-900">
                {inspectedPoint
                  ? inspectedPoint.label || 'Custom Map Point'
                  : selectedZone?.name}
              </h3>
              <p className="text-xs text-slate-500">
                {inspectedPoint
                  ? `Lat ${formatCoord(activeCoords?.lat)}, Lon ${formatCoord(activeCoords?.lng)}`
                  : `${selectedZone?.area} • ${formatCoord(selectedZone?.lat)}, ${formatCoord(selectedZone?.lng)}`}
              </p>
            </div>

            {!inspectedPoint && severity && (
              <span
                className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-semibold ${severity.badgeClass}`}
              >
                {severity.label} Risk
              </span>
            )}
          </div>

          {/* Risk score bar when a sample flood zone is active */}
          {!inspectedPoint && selectedZone && severity && (
            <div className="mt-3.5 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-600">
                  Sample Flood Risk Index
                </span>
                <span className="font-bold text-slate-900">
                  {selectedZone.riskScore} / 100
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${selectedZone.riskScore}%`,
                    backgroundColor: severity.color,
                  }}
                />
              </div>
              <p className="text-xs text-slate-600">{severity.summary}</p>
            </div>
          )}

          {inspectedPoint && selectedZone && (
            <div className="mt-3 rounded-lg border border-sky-200/80 bg-sky-50/70 px-3 py-2 text-xs text-sky-900">
              Nearest sample flood zone:{' '}
              <button
                type="button"
                onClick={() => onSelectZone(selectedZone)}
                className="font-semibold underline decoration-sky-400 underline-offset-2 hover:text-sky-700"
              >
                {selectedZone.name}
              </button>{' '}
              ({SEVERITY_CONFIG[selectedZone.severity]?.label} Risk)
            </div>
          )}
        </section>

        {/* Rainfall Information */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h4 className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-slate-700 uppercase">
              <CloudRain className="h-4 w-4 text-sky-600" />
              Rainfall Information
            </h4>
            {weatherLoading ? (
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                <Loader2 className="h-3 w-3 animate-spin" />
                Checking live feed...
              </span>
            ) : liveWeather ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                <Radio className="h-2.5 w-2.5" />
                Live Weather Connected
              </span>
            ) : (
              <span className="text-[11px] text-slate-400">
                Sample metrics active
              </span>
            )}
          </div>

          {/* Live weather card if backend /api/weather responded */}
          {liveWeather && (
            <div className="grid grid-cols-3 gap-2 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
              <div>
                <div className="text-[11px] text-emerald-700">Current Rain</div>
                <div className="text-sm font-bold text-slate-900">
                  {currentRain ?? 0} {rainUnit}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-emerald-700">Precipitation</div>
                <div className="text-sm font-bold text-slate-900">
                  {currentPrecip ?? 0} {rainUnit}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-emerald-700">Temp / RH</div>
                <div className="text-sm font-bold text-slate-900">
                  {temp ?? '--'}°C / {humidity ?? '--'}%
                </div>
              </div>
            </div>
          )}

          {weatherError && (
            <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
              {weatherError}
            </p>
          )}

          {/* Sample rainfall & drainage metrics */}
          {selectedZone && (
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-slate-200 p-3">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>1-Hour Rainfall</span>
                  <span className="font-medium text-amber-700">Sample</span>
                </div>
                <div className="mt-1 flex items-baseline gap-1">
                  <span className="text-lg font-bold text-slate-900">
                    {selectedZone.rainfall.last1hMm}
                  </span>
                  <span className="text-xs text-slate-500">mm/hr</span>
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  Intensity: {selectedZone.rainfall.intensityLabel}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-3">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>24-Hour Total</span>
                  <span className="font-medium text-amber-700">Sample</span>
                </div>
                <div className="mt-1 flex items-baseline gap-1">
                  <span className="text-lg font-bold text-slate-900">
                    {selectedZone.rainfall.last24hMm}
                  </span>
                  <span className="text-xs text-slate-500">mm</span>
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  Drainage load: {selectedZone.rainfall.drainageLoadPct}%
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Flood-Risk Details */}
        {selectedZone && (
          <section className="space-y-2.5">
            <h4 className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-slate-700 uppercase">
              <AlertTriangle className="h-4 w-4 text-orange-500" />
              Flood-Risk Details (Sample)
            </h4>

            <div className="space-y-2 rounded-xl border border-slate-200 p-3.5 text-xs">
              <div className="flex items-start gap-2.5">
                <Compass className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                <div>
                  <div className="font-semibold text-slate-800">
                    Terrain &amp; Drainage Context
                  </div>
                  <div className="text-slate-600">
                    {selectedZone.floodDetails.elevationNote}
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Droplets className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-500" />
                <div>
                  <div className="font-semibold text-slate-800">
                    Waterlogging Outlook
                  </div>
                  <div className="text-slate-600">
                    {selectedZone.floodDetails.waterloggingRisk}
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Gauge className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-500" />
                <div>
                  <div className="font-semibold text-slate-800">
                    Tidal / Outflow Factor
                  </div>
                  <div className="text-slate-600">
                    {selectedZone.floodDetails.tideInfluence}
                  </div>
                </div>
              </div>
            </div>

            {/* Readiness Guidance */}
            <div className="rounded-xl border border-sky-100 bg-sky-50/60 p-3.5">
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-sky-900">
                <ShieldCheck className="h-4 w-4 text-sky-600" />
                Flood Readiness Guidance
              </div>
              <ul className="space-y-1 text-xs text-sky-900/90">
                {selectedZone.floodDetails.advisories.map((tip, index) => (
                  <li key={index} className="flex items-start gap-1.5">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-sky-600" />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {/* Quick Zone Selector */}
        <section className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-bold tracking-wide text-slate-700 uppercase">
              Mangaluru Sample Zones ({filteredZones.length})
            </h4>
            <div className="flex flex-wrap gap-1">
              {['all', 'critical', 'high', 'moderate', 'low'].map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setSeverityFilter(level)}
                  className={`rounded-full px-2 py-0.5 text-[11px] font-medium capitalize transition ${
                    severityFilter === level
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {level}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            {filteredZones.map((zone) => {
              const cfg = SEVERITY_CONFIG[zone.severity] || SEVERITY_CONFIG.low
              const active = !inspectedPoint && selectedZone?.id === zone.id
              return (
                <button
                  key={zone.id}
                  type="button"
                  onClick={() => onSelectZone(zone)}
                  className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left transition ${
                    active
                      ? 'border-sky-400 bg-sky-50/70 shadow-xs'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0 pr-2">
                    <div className="truncate text-xs font-semibold text-slate-900">
                      {zone.name}
                    </div>
                    <div className="truncate text-[11px] text-slate-500">
                      {zone.area} • {zone.rainfall.last1hMm} mm/hr
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${cfg.badgeClass}`}
                  >
                    {cfg.label}
                  </span>
                </button>
              )
            })}
          </div>
        </section>
      </div>
    </aside>
  )
}
