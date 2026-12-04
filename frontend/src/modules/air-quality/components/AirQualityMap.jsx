import { useEffect } from 'react'
import { CircleMarker, MapContainer, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import { getAqiCategory } from '../airQualityCategories'

function MapResizer() {
  const map = useMap()

  useEffect(() => {
    const timer = window.setTimeout(() => {
      map.invalidateSize()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [map])

  return null
}

function MapViewUpdater({ coords }) {
  const map = useMap()

  useEffect(() => {
    if (!coords) return
    map.flyTo([coords.lat, coords.lon], 12, { duration: 0.75 })
  }, [coords, map])

  return null
}

function MapClickHandler({ onLocationSelect }) {
  useMapEvents({
    click(event) {
      onLocationSelect?.({
        lat: Number(event.latlng.lat.toFixed(5)),
        lon: Number(event.latlng.lng.toFixed(5)),
      })
    },
  })
  return null
}

function formatValue(value, unit) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 'Unavailable'
  }
  const rounded = Math.abs(value) >= 100 ? Math.round(value) : Math.round(value * 10) / 10
  return `${rounded}${unit ? ` ${unit}` : ''}`
}

export function AirQualityMap({ coords, airQuality, status, error, standard, onLocationSelect }) {
  const current = airQuality?.current_air_quality ?? null
  const units = airQuality?.units ?? {}
  const selectedValue =
    current && standard === 'us' ? current.us_aqi : current?.european_aqi
  const category = getAqiCategory(standard, selectedValue)

  return (
    <section
      aria-label="Air quality map"
      className="relative h-[420px] w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-sm"
      style={{ height: 420, minHeight: 420 }}
    >
      <MapContainer
        center={[coords.lat, coords.lon]}
        zoom={12}
        scrollWheelZoom
        className="h-full w-full"
        style={{ height: '100%', width: '100%' }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <MapResizer />
        <MapViewUpdater coords={coords} />
        <MapClickHandler onLocationSelect={onLocationSelect} />

        <CircleMarker
          center={[coords.lat, coords.lon]}
          radius={10}
          pathOptions={{
            color: '#ffffff',
            weight: 3,
            fillColor: category?.color || '#7c3aed',
            fillOpacity: 0.95,
          }}
        >
          <Popup>
            <div className="min-w-52 space-y-2 text-slate-800">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold tracking-wide text-purple-700 uppercase">
                  Open-Meteo / CAMS
                </span>
                <span className="rounded-full bg-purple-50 px-2 py-0.5 text-[10px] font-semibold text-purple-800 ring-1 ring-purple-200">
                  Modelled grid cell
                </span>
              </div>

              <h3 className="text-sm font-semibold leading-tight text-slate-900">
                {coords.lat.toFixed(4)}, {coords.lon.toFixed(4)}
              </h3>

              {status === 'loading' && (
                <p className="text-xs text-slate-500">Loading air quality data…</p>
              )}

              {status === 'error' && (
                <p className="text-xs text-rose-600">
                  {error || 'Unable to load air quality data.'}
                </p>
              )}

              {status === 'success' && (
                <>
                  <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-50 p-2 text-[11px]">
                    <div>
                      <div className="text-slate-400">US AQI</div>
                      <div className="font-semibold text-slate-800">
                        {formatValue(current?.us_aqi, units.us_aqi || 'USAQI')}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400">European AQI</div>
                      <div className="font-semibold text-slate-800">
                        {formatValue(current?.european_aqi, units.european_aqi || 'EAQI')}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                    <div>
                      <span className="text-slate-400">PM2.5: </span>
                      <span className="font-semibold text-slate-800">
                        {formatValue(current?.pm2_5, units.pm2_5 || 'µg/m³')}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400">PM10: </span>
                      <span className="font-semibold text-slate-800">
                        {formatValue(current?.pm10, units.pm10 || 'µg/m³')}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400">CO: </span>
                      <span className="font-semibold text-slate-800">
                        {formatValue(current?.carbon_monoxide, units.carbon_monoxide || 'µg/m³')}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400">NO₂: </span>
                      <span className="font-semibold text-slate-800">
                        {formatValue(current?.nitrogen_dioxide, units.nitrogen_dioxide || 'µg/m³')}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400">O₃: </span>
                      <span className="font-semibold text-slate-800">
                        {formatValue(current?.ozone, units.ozone || 'µg/m³')}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400">SO₂: </span>
                      <span className="font-semibold text-slate-800">
                        {formatValue(current?.sulphur_dioxide, units.sulphur_dioxide || 'µg/m³')}
                      </span>
                    </div>
                  </div>

                  {category && (
                    <div className="text-[11px] font-medium text-slate-600">
                      {standard === 'us' ? 'US' : 'European'} AQI category: {category.label}
                    </div>
                  )}

                  <p className="text-[10px] leading-snug text-slate-500">
                    Modelled CAMS grid-cell estimate (~11 km EU / ~45 km global). Not a
                    street-level measurement or monitoring-station reading.
                  </p>
                </>
              )}
            </div>
          </Popup>
        </CircleMarker>
      </MapContainer>

      <div className="pointer-events-none absolute top-3 left-3 z-[999] hidden rounded-xl border border-slate-200/80 bg-white/90 px-3 py-1.5 text-xs text-slate-700 shadow-sm backdrop-blur-sm sm:block">
        <span className="font-semibold text-slate-900">Air Quality</span>
        <span className="mx-1.5 text-slate-300">|</span>
        <span>Click the map to inspect a coordinate</span>
      </div>
    </section>
  )
}
