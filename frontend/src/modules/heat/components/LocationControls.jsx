import { useState } from 'react'
import { Compass, Loader2, MapPin, RefreshCw, Search } from 'lucide-react'
import { HEAT_PRESET_COORDINATES } from '../heatMapConfig'

export function LocationControls({
  coords,
  resolvedLocation,
  loading,
  onSelectCoords,
  onRefresh,
}) {
  const [prevCoords, setPrevCoords] = useState(coords)
  const [latInput, setLatInput] = useState(String(coords.lat))
  const [lonInput, setLonInput] = useState(String(coords.lon))
  const [validationError, setValidationError] = useState('')
  const [geoLoading, setGeoLoading] = useState(false)

  if (coords.lat !== prevCoords.lat || coords.lon !== prevCoords.lon) {
    setPrevCoords(coords)
    setLatInput(String(coords.lat))
    setLonInput(String(coords.lon))
    setValidationError('')
  }

  function syncAndSubmit(nextLat, nextLon) {
    setLatInput(String(nextLat))
    setLonInput(String(nextLon))
    setValidationError('')
    onSelectCoords({ lat: nextLat, lon: nextLon })
  }

  function handleFormSubmit(event) {
    event.preventDefault()
    const parsedLat = Number(latInput.trim())
    const parsedLon = Number(lonInput.trim())

    if (latInput.trim() === '' || !Number.isFinite(parsedLat) || parsedLat < -90 || parsedLat > 90) {
      setValidationError('Enter a valid latitude between -90 and 90.')
      return
    }
    if (
      lonInput.trim() === '' ||
      !Number.isFinite(parsedLon) ||
      parsedLon < -180 ||
      parsedLon > 180
    ) {
      setValidationError('Enter a valid longitude between -180 and 180.')
      return
    }

    syncAndSubmit(Number(parsedLat.toFixed(4)), Number(parsedLon.toFixed(4)))
  }

  function handleUseMyLocation() {
    if (!navigator.geolocation) {
      setValidationError('Geolocation is not supported by your browser.')
      return
    }

    setGeoLoading(true)
    setValidationError('')

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setGeoLoading(false)
        const nextLat = Number(position.coords.latitude.toFixed(4))
        const nextLon = Number(position.coords.longitude.toFixed(4))
        syncAndSubmit(nextLat, nextLon)
      },
      (geoError) => {
        setGeoLoading(false)
        setValidationError(
          geoError?.message
            ? `Location lookup unavailable: ${geoError.message}`
            : 'Unable to access your device location.',
        )
      },
      { enableHighAccuracy: false, timeout: 10000 },
    )
  }

  return (
    <section
      aria-label="Location selection"
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <form onSubmit={handleFormSubmit} className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label
              htmlFor="heat-lat-input"
              className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-600"
            >
              Latitude
            </label>
            <input
              id="heat-lat-input"
              type="text"
              inputMode="decimal"
              value={latInput}
              onChange={(e) => setLatInput(e.target.value)}
              placeholder="e.g. 28.6139"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-500/20"
            />
          </div>

          <div>
            <label
              htmlFor="heat-lon-input"
              className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-600"
            >
              Longitude
            </label>
            <input
              id="heat-lon-input"
              type="text"
              inputMode="decimal"
              value={lonInput}
              onChange={(e) => setLonInput(e.target.value)}
              placeholder="e.g. 77.2090"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-500/20"
            />
          </div>

          <div className="flex items-end gap-2">
            <button
              type="submit"
              disabled={loading}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Search className="h-4 w-4" />
              <span>Check Heat Risk</span>
            </button>
          </div>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleUseMyLocation}
            disabled={loading || geoLoading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {geoLoading ? (
              <Loader2 className="h-4 w-4 animate-spin text-amber-600" />
            ) : (
              <Compass className="h-4 w-4 text-amber-600" />
            )}
            <span>Use My Location</span>
          </button>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            aria-label="Refresh weather readings"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin text-amber-600' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      <div className="mt-3 flex flex-col gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-medium text-slate-500">Quick coordinates (live API):</span>
          {HEAT_PRESET_COORDINATES.map((preset) => {
            const isActive =
              Math.abs(coords.lat - preset.lat) < 0.001 &&
              Math.abs(coords.lon - preset.lon) < 0.001
            return (
              <button
                key={preset.name}
                type="button"
                disabled={loading}
                onClick={() => syncAndSubmit(preset.lat, preset.lon)}
                className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                  isActive
                    ? 'bg-amber-100 text-amber-900 ring-1 ring-amber-300'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {preset.name}
              </button>
            )
          })}
        </div>

        {resolvedLocation && (
          <div className="inline-flex items-center gap-1.5 text-xs text-slate-600">
            <MapPin className="h-3.5 w-3.5 text-emerald-600" />
            <span>
              {resolvedLocation.latitude.toFixed(4)}, {resolvedLocation.longitude.toFixed(4)}
              {resolvedLocation.timezone ? ` · ${resolvedLocation.timezone}` : ''}
            </span>
          </div>
        )}
      </div>

      {validationError && (
        <p role="alert" className="mt-2.5 text-xs font-medium text-rose-600">
          {validationError}
        </p>
      )}
    </section>
  )
}
