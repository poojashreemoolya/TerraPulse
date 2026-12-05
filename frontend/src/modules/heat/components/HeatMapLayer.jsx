import { Circle, CircleMarker, Pane, Popup } from 'react-leaflet'
import { describeWeatherCode } from '../../../services/weatherApi'
import { HEAT_MAP_RISK_COLORS, HEAT_PRESET_COORDINATES } from '../heatMapConfig'

const NEUTRAL_STYLE = {
  label: 'Pending',
  color: '#64748b',
  fillColor: '#94a3b8',
  radiusMeters: 1000,
}

function formatMetric(value, unit = '') {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 'Unavailable'
  }
  return `${value}${unit ? ` ${unit}` : ''}`
}

/**
 * Leaflet layer rendered inside Member 2's FloodMap `{children}` extension point.
 * Displays live Open-Meteo heat exposure for the active coordinate plus clickable reference pins.
 */
export function HeatMapLayer({
  coords,
  resolvedLocation,
  currentWeather,
  units = {},
  assessment,
  loading,
  error,
  onSelectPoint,
}) {
  const activeStyle =
    assessment?.status === 'ready' && assessment?.level?.id
      ? HEAT_MAP_RISK_COLORS[assessment.level.id] || NEUTRAL_STYLE
      : NEUTRAL_STYLE

  const condition = currentWeather ? describeWeatherCode(currentWeather.weather_code) : null

  return (
    <Pane name="heat-intelligence-pane" style={{ zIndex: 420 }}>
      {/* Clickable quick-reference city pins (coordinates only — live readings fetched on click) */}
      {HEAT_PRESET_COORDINATES.map((preset) => {
        const isCurrent =
          Math.abs(coords.lat - preset.lat) < 0.01 &&
          Math.abs(coords.lon - preset.lon) < 0.01
        if (isCurrent) return null

        return (
          <CircleMarker
            key={preset.name}
            center={[preset.lat, preset.lon]}
            radius={7}
            pathOptions={{
              color: '#ffffff',
              weight: 2,
              fillColor: '#d97706',
              fillOpacity: 0.85,
            }}
            eventHandlers={{
              click: () => onSelectPoint?.({ lat: preset.lat, lon: preset.lon }),
            }}
          >
            <Popup>
              <div className="min-w-40 space-y-1 text-xs text-slate-800">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-amber-700">
                  Reference Location
                </div>
                <div className="text-sm font-semibold text-slate-900">{preset.name}</div>
                <div className="text-slate-500">
                  {preset.lat.toFixed(4)}, {preset.lon.toFixed(4)}
                </div>
                <div className="pt-0.5 text-[11px] font-medium text-amber-800">
                  Loading live Open-Meteo heat risk on click
                </div>
              </div>
            </Popup>
          </CircleMarker>
        )
      })}

      {/* Active heat-exposure radius around selected coordinate */}
      <Circle
        center={[coords.lat, coords.lon]}
        radius={activeStyle.radiusMeters}
        pathOptions={{
          color: activeStyle.color,
          weight: 2,
          opacity: 0.85,
          fillColor: activeStyle.fillColor,
          fillOpacity: 0.22,
        }}
      />

      {/* Active live weather & heat-risk marker */}
      <CircleMarker
        center={[coords.lat, coords.lon]}
        radius={11}
        pathOptions={{
          color: '#0f172a',
          weight: 2.5,
          fillColor: activeStyle.color,
          fillOpacity: 0.95,
        }}
      >
        <Popup>
          <div className="min-w-52 space-y-2 text-slate-800">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-amber-700">
                Live Heat Monitor
              </span>
              {loading ? (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                  Fetching...
                </span>
              ) : assessment?.status === 'ready' ? (
                <span
                  className="rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                  style={{ backgroundColor: activeStyle.color }}
                >
                  {assessment.level.label} ({assessment.score}/100)
                </span>
              ) : (
                <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                  Unavailable
                </span>
              )}
            </div>

            <div>
              <div className="text-xs font-semibold text-slate-900">
                {coords.lat.toFixed(4)}, {coords.lon.toFixed(4)}
              </div>
              {resolvedLocation?.timezone && (
                <div className="text-[11px] text-slate-500">{resolvedLocation.timezone}</div>
              )}
            </div>

            {error ? (
              <p className="rounded-lg bg-rose-50 p-2 text-[11px] text-rose-700">{error}</p>
            ) : currentWeather ? (
              <>
                <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-50 p-2 text-[11px]">
                  <div>
                    <div className="text-slate-400">Air Temp</div>
                    <div className="font-semibold text-slate-900">
                      {formatMetric(currentWeather.temperature_2m, units.temperature_2m || '°C')}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Feels Like</div>
                    <div className="font-semibold text-slate-900">
                      {formatMetric(
                        currentWeather.apparent_temperature,
                        units.apparent_temperature || units.temperature_2m || '°C',
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Humidity</div>
                    <div className="font-semibold text-slate-900">
                      {formatMetric(
                        currentWeather.relative_humidity_2m,
                        units.relative_humidity_2m || '%',
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Wind</div>
                    <div className="font-semibold text-slate-900">
                      {formatMetric(currentWeather.wind_speed_10m, units.wind_speed_10m || 'km/h')}
                    </div>
                  </div>
                </div>

                {condition && (
                  <div className="text-[11px] text-slate-600">
                    <span className="font-medium text-slate-800">Condition:</span>{' '}
                    {condition.label}
                  </div>
                )}

                {assessment?.status === 'ready' && (
                  <div className="text-[11px] text-slate-600">
                    <span className="font-medium text-slate-800">Main driver:</span>{' '}
                    {assessment.primaryDriver}
                  </div>
                )}
              </>
            ) : (
              <p className="text-[11px] text-slate-500">
                Waiting for live Open-Meteo readings...
              </p>
            )}
          </div>
        </Popup>
      </CircleMarker>
    </Pane>
  )
}
