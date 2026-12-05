import { useEffect } from 'react'
import {
  MapContainer,
  TileLayer,
  Pane,
  Polyline,
  Polygon,
  Circle,
  CircleMarker,
  Popup,
  useMap,
  useMapEvents,
} from 'react-leaflet'
import {
  DEFAULT_MAP_CENTER,
  SEVERITY_CONFIG,
  WATER_BODY_STYLES,
} from '../../data/floodSampleData'
import MapControls from './MapControls'
import MapLegend from './MapLegend'
import { formatHourlyTime } from '../../services/weatherApi'

function MapViewUpdater({ focusTarget }) {
  const map = useMap()

  useEffect(() => {
    if (!focusTarget) return
    map.flyTo([focusTarget.lat, focusTarget.lng], focusTarget.zoom ?? 14, {
      duration: 0.75,
    })
  }, [focusTarget, map])

  return null
}

function MapClickHandler({ onMapClick }) {
  useMapEvents({
    click(event) {
      onMapClick?.({
        lat: Number(event.latlng.lat.toFixed(5)),
        lng: Number(event.latlng.lng.toFixed(5)),
      })
    },
  })
  return null
}

export default function FloodMap({
  zones,
  liveWeather = null,
  waterBodies = [],
  waterBodiesState,
  onRetryWaterBodies,
  selectedZoneId,
  inspectedPoint,
  userLocation,
  focusTarget,
  layers,
  onToggleLayer,
  onSelectZone,
  onInspectPoint,
  onUserLocated,
  onResetView,
  children,
}) {
  const selectedZone = zones.find((zone) => zone.id === selectedZoneId)
  const rainfallPoint = inspectedPoint || (selectedZone
    ? { lat: selectedZone.lat, lng: selectedZone.lng }
    : null)
  const hourlyForecast = liveWeather?.hourlyForecast || []
  const maxHourlyPrecip = hourlyForecast.reduce(
    (max, entry) => Math.max(max, Number(entry?.precipitationMm) || 0),
    0
  )
  const rainfallColor =
    maxHourlyPrecip >= 30
      ? '#dc2626'
      : maxHourlyPrecip >= 10
        ? '#f97316'
        : maxHourlyPrecip >= 2
          ? '#f59e0b'
          : '#10b981'

  return (
    <div className="relative h-full w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-sm">
      <MapContainer
        center={[DEFAULT_MAP_CENTER.lat, DEFAULT_MAP_CENTER.lng]}
        zoom={DEFAULT_MAP_CENTER.zoom}
        zoomControl={false}
        scrollWheelZoom={true}
        className="h-full w-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <MapViewUpdater focusTarget={focusTarget} />
        <MapClickHandler onMapClick={onInspectPoint} />

        {/* OpenStreetMap water bodies layer (rendered below flood markers) */}
        {layers.waterBodies && waterBodies.length > 0 && (
          <Pane name="water-bodies-pane" style={{ zIndex: 350 }}>
            {waterBodies.map((feature) => {
              const style =
                WATER_BODY_STYLES[feature.category] || WATER_BODY_STYLES.lake

              const popupContent = (
                <Popup>
                  <div className="min-w-44 space-y-1 text-slate-800">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold tracking-wide text-sky-700 uppercase">
                        OpenStreetMap
                      </span>
                      <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-800 ring-1 ring-sky-200">
                        {feature.typeLabel}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold leading-tight text-slate-900">
                      {feature.name}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Tag: <span className="font-mono">{feature.osmTag}</span> (
                      {feature.osmId})
                    </p>
                  </div>
                </Popup>
              )

              if (feature.geometryType === 'polygon') {
                return (
                  <Polygon
                    key={feature.id}
                    positions={feature.positions}
                    pathOptions={{
                      color: style.color,
                      weight: style.weight,
                      opacity: style.opacity,
                      fillColor: style.fillColor,
                      fillOpacity: style.fillOpacity,
                    }}
                  >
                    {popupContent}
                  </Polygon>
                )
              }

              return (
                <Polyline
                  key={feature.id}
                  positions={feature.positions}
                  pathOptions={{
                    color: style.color,
                    weight: style.weight,
                    opacity: style.opacity,
                  }}
                >
                  {popupContent}
                </Polyline>
              )
            })}
          </Pane>
        )}

        {/* Sample flood-risk zones and markers around Mangaluru */}
        {zones.map((zone) => {
          const style = SEVERITY_CONFIG[zone.severity] || SEVERITY_CONFIG.low
          const isSelected = zone.id === selectedZoneId
          const showMarker =
            layers.floodMarkers ||
            (layers.waterloggingHotspots && zone.isWaterloggingHotspot)

          return (
            <div key={zone.id}>
              {layers.riskZones && (
                <Circle
                  center={[zone.lat, zone.lng]}
                  radius={style.radiusMeters}
                  pathOptions={{
                    color: style.color,
                    weight: isSelected ? 2 : 1,
                    opacity: isSelected ? 0.85 : 0.45,
                    fillColor: style.fillColor,
                    fillOpacity: isSelected ? 0.25 : 0.14,
                  }}
                />
              )}

              {layers.waterloggingHotspots && zone.isWaterloggingHotspot && (
                <CircleMarker
                  center={[zone.lat, zone.lng]}
                  radius={isSelected ? 17 : 14}
                  pathOptions={{
                    color: '#0284c7',
                    weight: 2,
                    dashArray: '4 4',
                    fillOpacity: 0,
                  }}
                />
              )}

              {showMarker && (
                <CircleMarker
                  center={[zone.lat, zone.lng]}
                  radius={isSelected ? 11 : 8.5}
                  pathOptions={{
                    color: isSelected ? '#0f172a' : '#ffffff',
                    weight: isSelected ? 3 : 2,
                    fillColor: style.color,
                    fillOpacity: 0.95,
                  }}
                  bubblingMouseEvents={false}
                  eventHandlers={{
                    click: () => onSelectZone(zone),
                  }}
                >
                  <Popup>
                    <div className="min-w-48 space-y-1.5 text-slate-800">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-semibold tracking-wide text-amber-700 uppercase">
                          Sample Data
                        </span>
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                          style={{ backgroundColor: style.color }}
                        >
                          {style.label} ({zone.riskScore}/100)
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold leading-tight text-slate-900">
                        {zone.name}
                      </h3>
                      <p className="text-xs text-slate-500">{zone.area}</p>
                      <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-50 p-2 text-[11px]">
                        <div>
                          <div className="text-slate-400">1h Rain (Sample)</div>
                          <div className="font-semibold text-slate-800">
                            {zone.rainfall.last1hMm} mm
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-400">24h Rain (Sample)</div>
                          <div className="font-semibold text-slate-800">
                            {zone.rainfall.last24hMm} mm
                          </div>
                        </div>
                      </div>
                      {zone.isWaterloggingHotspot && (
                        <div className="text-[11px] font-medium text-sky-700">
                          • Waterlogging hotspot
                        </div>
                      )}
                    </div>
                  </Popup>
                </CircleMarker>
              )}
            </div>
          )
        })}

        {/* Custom clicked inspection pin */}
        {inspectedPoint && (
          <CircleMarker
            center={[inspectedPoint.lat, inspectedPoint.lng]}
            radius={8}
            pathOptions={{
              color: '#ffffff',
              weight: 2.5,
              fillColor: '#0284c7',
              fillOpacity: 1,
            }}
          >
            <Popup>
              <div className="text-xs text-slate-800">
                <div className="font-semibold text-slate-900">
                  Inspected Coordinate
                </div>
                <div className="text-slate-500">
                  {inspectedPoint.lat.toFixed(4)}, {inspectedPoint.lng.toFixed(4)}
                </div>
              </div>
            </Popup>
          </CircleMarker>
        )}

        {/* User geolocation pin */}
        {layers.userLocation && userLocation && (
          <>
            {userLocation.accuracy && (
              <Circle
                center={[userLocation.lat, userLocation.lng]}
                radius={Math.min(userLocation.accuracy, 500)}
                pathOptions={{
                  color: '#0284c7',
                  weight: 1,
                  fillColor: '#38bdf8',
                  fillOpacity: 0.15,
                }}
              />
            )}
            <CircleMarker
              center={[userLocation.lat, userLocation.lng]}
              radius={8}
              pathOptions={{
                color: '#ffffff',
                weight: 3,
                fillColor: '#0369a1',
                fillOpacity: 1,
              }}
            >
              <Popup>
                <div className="text-xs text-slate-800">
                  <div className="font-semibold text-slate-900">Your Location</div>
                  <div className="text-slate-500">
                    {userLocation.lat.toFixed(4)}, {userLocation.lng.toFixed(4)}
                  </div>
                </div>
              </Popup>
            </CircleMarker>
          </>
        )}

        {/* Live rainfall forecast layer (real Open-Meteo data, no demo values) */}
        {layers.rainfall && liveWeather && rainfallPoint && (
          <Pane name="rainfall-forecast-pane" style={{ zIndex: 450 }}>
            <Circle
              center={[rainfallPoint.lat, rainfallPoint.lng]}
              radius={Math.max(600, maxHourlyPrecip * 120)}
              pathOptions={{
                color: rainfallColor,
                weight: 2,
                opacity: 0.85,
                fillColor: rainfallColor,
                fillOpacity: 0.18,
                dashArray: '6 4',
              }}
            >
              <Popup>
                <div className="min-w-52 space-y-1.5 text-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold tracking-wide text-sky-700 uppercase">
                      Live Rainfall Forecast
                    </span>
                    <span
                      className="rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                      style={{ backgroundColor: rainfallColor }}
                    >
                      {maxHourlyPrecip.toFixed(1)} mm/h peak
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Source: {liveWeather.source?.provider || 'Open-Meteo'}
                    {liveWeather.updatedAt ? ` · Updated ${new Date(liveWeather.updatedAt).toLocaleTimeString()}` : ''}
                  </p>
                  <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-50 p-2 text-[11px]">
                    <div>
                      <div className="text-slate-400">Last 1 h</div>
                      <div className="font-semibold text-slate-800">
                        {liveWeather.rainfall?.last1hMm ?? '--'} {liveWeather.rainfall?.unit || 'mm'}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400">Last 24 h</div>
                      <div className="font-semibold text-slate-800">
                        {liveWeather.rainfall?.last24hMm ?? '--'} {liveWeather.rainfall?.unit || 'mm'}
                      </div>
                    </div>
                  </div>
                  {hourlyForecast.length > 0 && (
                    <div className="space-y-0.5">
                      <div className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
                        Next 6 hours
                      </div>
                      <ul className="space-y-0.5 text-[11px]">
                        {hourlyForecast.slice(0, 6).map((entry) => (
                          <li key={entry.time} className="flex justify-between gap-2">
                            <span className="text-slate-600">
                              {formatHourlyTime(entry.time, liveWeather?.location)}
                            </span>
                            <span className="font-medium text-slate-800">
                              {(entry.precipitationMm ?? 0).toFixed(1)} mm
                              {entry.probabilityPct != null ? ` · ${Math.round(entry.probabilityPct)}%` : ''}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </Popup>
            </Circle>
            <CircleMarker
              center={[rainfallPoint.lat, rainfallPoint.lng]}
              radius={7}
              pathOptions={{
                color: '#ffffff',
                weight: 2,
                fillColor: rainfallColor,
                fillOpacity: 0.95,
              }}
            />
          </Pane>
        )}

        {/* Extension point for other team modules (Heat layers, Community Reports) */}
        {children}

        <MapControls
          layers={layers}
          onToggleLayer={onToggleLayer}
          onUserLocated={onUserLocated}
          onResetView={onResetView}
          waterBodiesState={waterBodiesState}
          onRetryWaterBodies={onRetryWaterBodies}
        />
        <MapLegend />
      </MapContainer>

      {/* Subtle top-left helper pill */}
      <div className="pointer-events-none absolute top-3 left-3 z-[999] hidden rounded-xl border border-slate-200/80 bg-white/90 px-3 py-1.5 text-xs text-slate-700 shadow-sm backdrop-blur-sm sm:block">
        <span className="font-semibold text-slate-900">Mangaluru</span>
        <span className="mx-1.5 text-slate-300">|</span>
        <span>Click any marker or map point to inspect</span>
      </div>
    </div>
  )
}
