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
import { formatHourlyTime } from '../../services/weatherApi'

function formatCoord(value) {
  return typeof value === 'number' ? value.toFixed(4) : '--'
}

function CoverageBadge({ coverage, demoDataset }) {
  const status = coverage?.status
  const level =
    status === 'ready' ? coverage.level : status === 'loading' ? 'loading' : 'unknown'

  if (level === 'monitored') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
        <Radio className="h-3 w-3" />
        Monitored
      </span>
    )
  }

  if (level === 'demo') {
    // Only claim a named dataset when it is the one we actually render.
    const knownDataset = coverage?.demo?.datasetId === demoDataset?.id
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
        <FlaskConical className="h-3 w-3" />
        {knownDataset ? demoDataset?.label || 'Demo dataset' : 'Demo dataset'}
      </span>
    )
  }

  if (level === 'geographic') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-800">
        <MapPin className="h-3 w-3" />
        Geography only
      </span>
    )
  }

  if (level === 'loading') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
        <Loader2 className="h-3 w-3 animate-spin" />
        Checking coverage
      </span>
    )
  }

  if (level === 'unknown') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
        <MapPin className="h-3 w-3" />
        Coverage unknown
      </span>
    )
  }

  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
      <AlertTriangle className="h-3 w-3" />
      No coverage
    </span>
  )
}

function OutOfCoverageCard({ coverage }) {
  const nearestLocation = coverage?.nearestLocation
  const nearestDistrict = coverage?.nearestDistrict

  return (
    <section className="rounded-xl border border-slate-300 bg-slate-50 p-4">
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-slate-900">
            No flood data at this point
          </h3>
          <p className="mt-1 text-xs text-slate-600">
            {coverage?.status === 'loading'
              ? 'Checking which coverage applies here...'
              : coverage?.status === 'unavailable'
                ? 'Geography service unavailable. Only the Mangaluru demo dataset is available.'
                : coverage?.inBoundingBox === false
                  ? 'This point is outside the India coverage region, so there is no geographic or monitoring coverage.'
                  : 'Geography is known here, but there is no monitoring or demo dataset for this location.'}
          </p>
        </div>
      </div>

      {(nearestLocation || nearestDistrict) && (
        <dl className="mt-3 space-y-1.5 text-xs">
          {nearestLocation && (
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-slate-500">Nearest registered location</dt>
              <dd className="text-right font-semibold text-slate-800">
                {nearestLocation.name}
                {typeof nearestLocation.distanceKm === 'number' && (
                  <span className="font-normal text-slate-500">
                    {' '}
                    · {nearestLocation.distanceKm} km
                  </span>
                )}
              </dd>
            </div>
          )}
          {nearestDistrict && (
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-slate-500">Nearest registered district</dt>
              <dd className="text-right font-semibold text-slate-800">
                {nearestDistrict.name} ({nearestDistrict.stateCode})
              </dd>
            </div>
          )}
        </dl>
      )}

      <p className="mt-2.5 border-t border-slate-200 pt-2 text-[11px] leading-snug text-slate-500">
        Distances are straight-line (haversine). A registered district is a
        geographic reference only and does not imply monitoring.
      </p>
    </section>
  )
}

export default function FloodIntelligencePanel({
  zones,
  selectedZone,
  inspectedPoint,
  coverage,
  demoDataset,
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

  // Sample metrics are only ever shown when the backend confirms that demo data
  // applies at this point AND identifies the dataset we are actually rendering.
  const showDemoData =
    Boolean(selectedZone) &&
    coverage?.demo?.applicable === true &&
    coverage?.demo?.datasetId === demoDataset?.id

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

          <CoverageBadge coverage={coverage} demoDataset={demoDataset} />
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
          {showDemoData && severity && (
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

          {inspectedPoint && !selectedZone && (
            <div className="mt-3">
              <OutOfCoverageCard coverage={coverage} />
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
                  {currentRain ?? '--'} {rainUnit}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-emerald-700">Precipitation</div>
                <div className="text-sm font-bold text-slate-900">
                  {currentPrecip ?? '--'} {rainUnit}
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

          {/* Live rainfall accumulation and forecast (real backend data) */}
          {liveWeather && (
            <div className="space-y-2.5">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-semibold text-emerald-800">
                    Live rainfall (Open-Meteo)
                  </span>
                  <span className="text-emerald-700">
                    {liveWeather.source?.provider || 'Open-Meteo'}
                    {liveWeather.updatedAt
                      ? ` · ${new Date(liveWeather.updatedAt).toLocaleTimeString()}`
                      : ''}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <div className="text-[11px] text-emerald-700">Last 1 hour</div>
                    <div className="text-sm font-bold text-slate-900">
                      {liveWeather.rainfall?.last1hMm ?? '--'}{' '}
                      {liveWeather.rainfall?.unit || 'mm'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-emerald-700">Last 24 hours</div>
                    <div className="text-sm font-bold text-slate-900">
                      {liveWeather.rainfall?.last24hMm ?? '--'}{' '}
                      {liveWeather.rainfall?.unit || 'mm'}
                    </div>
                  </div>
                </div>

                {liveWeather.rainfall?.observedAt && (
                  <p className="text-[10px] leading-snug text-slate-500">
                    Observed: {liveWeather.rainfall.observedAt}
                    {liveWeather.rainfall?.basis
                      ? ` — ${liveWeather.rainfall.basis}`
                      : ''}
                  </p>
                )}
              </div>

              {weatherLoading && (
                <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
                  Loading 24-hour rainfall forecast...
                </p>
              )}

              {!weatherLoading && weatherError && (
                <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
                  {weatherError}
                </p>
              )}

              {!weatherLoading && !weatherError && liveWeather &&
                (!Array.isArray(liveWeather.hourlyForecast) ||
                  liveWeather.hourlyForecast.length === 0) && (
                  <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
                    24-hour rainfall forecast unavailable.
                  </p>
                )}

              {Array.isArray(liveWeather.hourlyForecast) &&
                liveWeather.hourlyForecast.length > 0 && (
                  <div className="rounded-xl border border-slate-200 p-3">
                    <div className="mb-2 flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-slate-700">
                        24-hour rainfall forecast
                      </span>
                      <span className="text-slate-400">mm per hour</span>
                    </div>
                    <div className="flex h-24 items-end gap-0.5 overflow-x-auto pb-1">
                      {(() => {
                        const slice = liveWeather.hourlyForecast.slice(0, 24)
                        const maxPrecip = slice.reduce(
                          (max, entry) => {
                            const value = Number(entry?.precipitationMm)
                            const safe = Number.isFinite(value) ? value : 0
                            return Math.max(max, safe)
                          },
                          0
                        )
                        return slice.map((entry, index) => {
                          const raw = Number(entry?.precipitationMm)
                          const precip = Number.isFinite(raw) ? raw : 0
                          const height =
                            maxPrecip > 0 ? Math.max(4, (precip / maxPrecip) * 100) : 4
                          const color =
                            precip >= 30
                              ? '#dc2626'
                              : precip >= 10
                                ? '#f97316'
                                : precip >= 2
                                  ? '#f59e0b'
                                  : '#10b981'
                          return (
                            <div
                              key={entry.time || index}
                              className="group relative flex-1 min-w-[6px]"
                              title={`${formatHourlyTime(entry.time, liveWeather?.location)}: ${precip.toFixed(1)} mm${
                                entry.probabilityPct != null
                                  ? ` (${Math.round(entry.probabilityPct)}% chance)`
                                  : ''
                              }`}
                            >
                              <div
                                className="w-full rounded-t-sm"
                                style={{ height: `${height}%`, backgroundColor: color }}
                              />
                            </div>
                          )
                        })
                      })()}
                    </div>
                    <div className="mt-1 flex justify-between text-[9px] text-slate-400">
                      <span>
                        {formatHourlyTime(
                          liveWeather.hourlyForecast[0]?.time,
                          liveWeather?.location
                        )}
                      </span>
                      <span>
                        {formatHourlyTime(
                          liveWeather.hourlyForecast[
                            Math.min(23, liveWeather.hourlyForecast.length - 1)
                          ]?.time,
                          liveWeather?.location
                        )}
                      </span>
                    </div>
                  </div>
                )}

              {Array.isArray(liveWeather.dailyForecast) &&
                liveWeather.dailyForecast.length > 0 && (
                  <div className="grid grid-cols-3 gap-2">
                    {liveWeather.dailyForecast.slice(0, 3).map((day) => (
                      <div
                        key={day.date}
                        className="rounded-xl border border-slate-200 p-2.5 text-center"
                      >
                        <div className="text-[10px] font-semibold text-slate-500">
                          {day.date ? day.date.slice(5) : '--'}
                        </div>
                        <div className="mt-1 text-sm font-bold text-slate-900">
                          {(Number(day.totalMm) || 0).toFixed(1)} mm
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {day.probabilityMaxPct != null
                            ? `${Math.round(day.probabilityMaxPct)}% chance`
                            : '—'}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
            </div>
          )}

          {/* Sample rainfall & drainage metrics */}
          {showDemoData && (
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
        {showDemoData && (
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
              Mangaluru Demo Zones ({filteredZones.length})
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
                      {zone.area}
                      {/* Sample metric: only while demo data actually applies here. */}
                      {showDemoData && <> • {zone.rainfall.last1hMm} mm/hr</>}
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
