import { useEffect, useRef, useState } from 'react'
import { useMap } from 'react-leaflet'
import L from 'leaflet'
import {
  Plus,
  Minus,
  LocateFixed,
  RotateCcw,
  Layers,
  Loader2,
  X,
} from 'lucide-react'
import { DEFAULT_MAP_CENTER } from '../../data/floodSampleData'

const LAYER_ITEMS = [
  {
    key: 'floodMarkers',
    label: 'Flood-Risk Markers',
    hint: 'Sample monitoring points',
  },
  {
    key: 'riskZones',
    label: 'Risk Radius Zones',
    hint: 'Estimated impact radius',
  },
  {
    key: 'waterloggingHotspots',
    label: 'Waterlogging Hotspots',
    hint: 'High-pooling junctions',
  },
  {
    key: 'waterBodies',
    label: 'Water Bodies (OSM)',
    hint: 'Rivers, coastline & lakes',
  },
  {
    key: 'rainfall',
    label: 'Rainfall Forecast',
    hint: 'Live Open-Meteo precipitation',
  },
  {
    key: 'userLocation',
    label: 'My Location Pin',
    hint: 'Browser GPS marker',
  },
]

export default function MapControls({
  layers,
  onToggleLayer,
  onUserLocated,
  onResetView,
  waterBodiesState,
  onRetryWaterBodies,
}) {
  const map = useMap()
  const containerRef = useRef(null)
  const [layersOpen, setLayersOpen] = useState(false)
  const [locating, setLocating] = useState(false)
  const [geoError, setGeoError] = useState(null)

  useEffect(() => {
    if (!containerRef.current) return
    L.DomEvent.disableClickPropagation(containerRef.current)
    L.DomEvent.disableScrollPropagation(containerRef.current)
  }, [])

  const handleZoomIn = () => {
    map.zoomIn()
  }

  const handleZoomOut = () => {
    map.zoomOut()
  }

  const handleReset = () => {
    setGeoError(null)
    map.flyTo(
      [DEFAULT_MAP_CENTER.lat, DEFAULT_MAP_CENTER.lng],
      DEFAULT_MAP_CENTER.zoom,
      { duration: 0.7 }
    )
    onResetView?.()
  }

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      setGeoError('Geolocation is not supported by your browser.')
      return
    }

    setLocating(true)
    setGeoError(null)

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude, accuracy } = position.coords
        setLocating(false)
        map.flyTo([latitude, longitude], 14, { duration: 0.9 })
        onUserLocated?.({
          lat: latitude,
          lng: longitude,
          accuracy,
        })
      },
      (error) => {
        setLocating(false)
        if (error.code === error.PERMISSION_DENIED) {
          setGeoError('Location access was denied. Enable GPS permission to locate yourself.')
        } else if (error.code === error.TIMEOUT) {
          setGeoError('Location request timed out. Please try again.')
        } else {
          setGeoError('Unable to determine your current location.')
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 30000,
      }
    )
  }

  return (
    <div
      ref={containerRef}
      style={{ pointerEvents: 'auto' }}
      className="pointer-events-auto absolute top-3 right-3 z-[1000] flex flex-col items-end gap-2"
    >
      {/* Primary zoom & locate control stack */}
      <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200/90 bg-white/95 shadow-lg backdrop-blur-sm">
        <button
          type="button"
          onClick={handleZoomIn}
          title="Zoom in"
          aria-label="Zoom in"
          className="flex h-9 w-9 items-center justify-center border-b border-slate-100 text-slate-700 transition hover:bg-slate-100 hover:text-slate-950"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={handleZoomOut}
          title="Zoom out"
          aria-label="Zoom out"
          className="flex h-9 w-9 items-center justify-center border-b border-slate-100 text-slate-700 transition hover:bg-slate-100 hover:text-slate-950"
        >
          <Minus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={handleLocateMe}
          disabled={locating}
          title="Locate Me"
          aria-label="Locate Me"
          className="flex h-9 w-9 items-center justify-center border-b border-slate-100 text-sky-600 transition hover:bg-sky-50 hover:text-sky-700 disabled:cursor-wait disabled:opacity-60"
        >
          {locating ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <LocateFixed className="h-4 w-4" />
          )}
        </button>
        <button
          type="button"
          onClick={handleReset}
          title="Reset to Mangaluru center"
          aria-label="Reset map view to Mangaluru"
          className="flex h-9 w-9 items-center justify-center text-slate-700 transition hover:bg-slate-100 hover:text-slate-950"
        >
          <RotateCcw className="h-4 w-4" />
        </button>
      </div>

      {/* Locate Me explicit labeled pill for quick discovery */}
      <button
        type="button"
        onClick={handleLocateMe}
        disabled={locating}
        className="flex items-center gap-1.5 rounded-xl border border-sky-200 bg-white/95 px-3 py-1.5 text-xs font-semibold text-sky-700 shadow-md backdrop-blur-sm transition hover:bg-sky-50 disabled:cursor-wait disabled:opacity-60"
      >
        {locating ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <LocateFixed className="h-3.5 w-3.5" />
        )}
        <span>{locating ? 'Locating...' : 'Locate Me'}</span>
      </button>

      {/* Layer controls button + popover */}
      <div className="relative flex flex-col items-end">
        <button
          type="button"
          onClick={() => setLayersOpen((prev) => !prev)}
          aria-expanded={layersOpen}
          className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold shadow-md backdrop-blur-sm transition ${
            layersOpen
              ? 'border-slate-800 bg-slate-900 text-white'
              : 'border-slate-200/90 bg-white/95 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Layers className="h-3.5 w-3.5" />
          <span>Layers</span>
        </button>

        {layersOpen && (
          <div className="absolute top-0 right-full mr-2 max-h-64 w-60 overflow-y-auto rounded-xl border border-slate-200/90 bg-white/95 p-3 shadow-xl backdrop-blur-md">
            <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2">
              <span className="text-xs font-semibold tracking-wide text-slate-800 uppercase">
                Map Layers
              </span>
              <button
                type="button"
                onClick={() => setLayersOpen(false)}
                aria-label="Close layers menu"
                className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="space-y-2">
              {LAYER_ITEMS.map((item) => (
                <div
                  key={item.key}
                  className="rounded-lg p-1.5 transition hover:bg-slate-50"
                >
                  <label className="flex cursor-pointer items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={Boolean(layers[item.key])}
                      onChange={() => onToggleLayer(item.key)}
                      className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                    />
                    <div className="leading-tight">
                      <div className="text-xs font-medium text-slate-800">
                        {item.label}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {item.hint}
                      </div>
                    </div>
                  </label>
                  {item.key === 'waterBodies' && layers.waterBodies && (
                    <div className="mt-1 pl-6 text-[10px]">
                      {waterBodiesState?.loading ? (
                        <span className="inline-flex items-center gap-1 text-sky-700">
                          <Loader2 className="h-2.5 w-2.5 animate-spin" />
                          Loading OpenStreetMap data...
                        </span>
                      ) : waterBodiesState?.error ? (
                        <span className="text-rose-600">
                          Load failed —{' '}
                          <button
                            type="button"
                            onClick={() => onRetryWaterBodies?.()}
                            className="font-semibold underline hover:text-rose-800"
                          >
                            Retry
                          </button>
                        </span>
                      ) : waterBodiesState?.loaded ? (
                        <span className="text-emerald-700">
                          {waterBodiesState.count} OSM features
                          {waterBodiesState.fromCache ? ' (cached)' : ''}
                        </span>
                      ) : null}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Water bodies loading / error banner when layer is active */}
      {layers.waterBodies && waterBodiesState?.loading && !layersOpen && (
        <div className="flex items-center gap-1.5 rounded-xl border border-sky-200 bg-white/95 px-3 py-1.5 text-[11px] font-medium text-sky-700 shadow-md backdrop-blur-sm">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          <span>Loading OSM water bodies...</span>
        </div>
      )}

      {layers.waterBodies && waterBodiesState?.error && (
        <div className="flex max-w-64 items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/95 px-3 py-2 text-[11px] text-amber-900 shadow-md backdrop-blur-sm">
          <div className="flex-1 leading-snug">
            <div>{waterBodiesState.error}</div>
            <button
              type="button"
              onClick={onRetryWaterBodies}
              className="mt-1 font-semibold text-amber-800 underline hover:text-amber-950"
            >
              Retry Overpass fetch
            </button>
          </div>
        </div>
      )}

      {/* Geolocation error banner */}
      {geoError && (
        <div className="flex max-w-60 items-start gap-2 rounded-xl border border-rose-200 bg-rose-50/95 px-3 py-2 text-[11px] text-rose-700 shadow-md backdrop-blur-sm">
          <span className="flex-1 leading-snug">{geoError}</span>
          <button
            type="button"
            onClick={() => setGeoError(null)}
            aria-label="Dismiss location error"
            className="text-rose-400 hover:text-rose-700"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  )
}
