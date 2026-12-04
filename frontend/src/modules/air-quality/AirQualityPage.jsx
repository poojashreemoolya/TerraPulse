import { useCallback, useEffect, useMemo, useState } from 'react'
import { Wind } from 'lucide-react'
import { fetchAirQualityByCoords } from '../../services/airQualityApi'
import { LocationControls } from './components/LocationControls'
import { AirQualityMap } from './components/AirQualityMap'
import { AqiGauge } from './components/AqiGauge'
import { PollutantCards } from './components/PollutantCards'
import { HealthGuidance } from './components/HealthGuidance'
import {
  AirQualityErrorState,
  AirQualityLoadingState,
  AirQualityUnavailableBanner,
} from './components/StateFeedback'
import { getAqiCategory } from './airQualityCategories'

const INITIAL_COORDS = { lat: 28.6139, lon: 77.209 }
const EMPTY_UNITS = {}

export function AirQualityPage() {
  const [coords, setCoords] = useState(INITIAL_COORDS)
  const [refreshTick, setRefreshTick] = useState(0)
  const [standard, setStandard] = useState('us')
  const [state, setState] = useState({
    status: 'loading',
    data: null,
    error: '',
    lastFetchedAt: null,
  })

  useEffect(() => {
    const controller = new AbortController()

    async function loadAirQuality() {
      setState((prev) => ({
        ...prev,
        status: 'loading',
        error: '',
      }))

      try {
        const payload = await fetchAirQualityByCoords(coords.lat, coords.lon, {
          signal: controller.signal,
        })
        setState({
          status: 'success',
          data: payload,
          error: '',
          lastFetchedAt: new Date(),
        })
      } catch (err) {
        if (err?.name === 'AbortError') return
        setState({
          status: 'error',
          data: null,
          error: err?.message || 'Unexpected error while fetching air quality readings.',
          lastFetchedAt: null,
        })
      }
    }

    loadAirQuality()
    return () => controller.abort()
  }, [coords.lat, coords.lon, refreshTick])

  const handleRefresh = useCallback(() => {
    setRefreshTick((tick) => tick + 1)
  }, [])

  const current = state.data?.current_air_quality ?? null
  const units = state.data?.units ?? EMPTY_UNITS
  const resolvedLocation = state.data?.location ?? null
  const metadata = state.data?.metadata ?? null
  const lastUpdated = state.data?.last_updated ?? null

  const selectedValue = current
    ? standard === 'us'
      ? current.us_aqi
      : current.european_aqi
    : null

  const category = useMemo(() => getAqiCategory(standard, selectedValue), [standard, selectedValue])

  const standardLabel = standard === 'us' ? 'US AQI' : 'European AQI'

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-purple-700">
            Air Quality Intelligence Module
          </p>
          <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Hyperlocal Air Quality Index
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Modelled CAMS air-quality forecasts via the Open-Meteo Air Quality API. Values are
            grid-cell estimates, not street-level or station measurements.
          </p>
        </div>

        {state.lastFetchedAt && (
          <p className="text-xs text-slate-500">
            Updated at {state.lastFetchedAt.toLocaleTimeString()}
          </p>
        )}
      </div>

      <LocationControls
        coords={coords}
        resolvedLocation={resolvedLocation}
        loading={state.status === 'loading'}
        onSelectCoords={setCoords}
        onRefresh={handleRefresh}
      />

      <AirQualityMap
        coords={coords}
        airQuality={state.data}
        status={state.status}
        error={state.error}
        standard={standard}
        onLocationSelect={setCoords}
      />

      {state.status === 'loading' && <AirQualityLoadingState />}

      {state.status === 'error' && (
        <AirQualityErrorState errorMessage={state.error} onRetry={handleRefresh} />
      )}

      {state.status === 'success' && (
        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-slate-700">AQI standard:</span>
                <div className="inline-flex rounded-full bg-slate-100 p-1">
                  {['us', 'european'].map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setStandard(key)}
                      className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                        standard === key
                          ? 'bg-purple-600 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {key === 'us' ? 'US AQI' : 'European AQI'}
                    </button>
                  ))}
                </div>
              </div>

              {current?.time && (
                <span className="text-xs text-slate-500">
                  Model time: {current.time}
                  {resolvedLocation?.timezone ? ` · ${resolvedLocation.timezone}` : ''}
                </span>
              )}
            </div>

            <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2 lg:items-center">
              <AqiGauge standard={standard} value={selectedValue} category={category} />

              <div className="space-y-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Displayed index
                  </p>
                  <p className="mt-1 text-lg font-bold text-slate-900">
                    {standardLabel}{' '}
                    <span className="text-sm font-medium text-slate-500">
                      {selectedValue != null && Number.isFinite(selectedValue)
                        ? `(${Math.round(selectedValue)})`
                        : '— unavailable'}
                    </span>
                  </p>
                  <p className="mt-2 text-xs text-slate-600">
                    {category ? category.guidance : 'No AQI value returned for this location.'}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Other standard
                  </p>
                  <p className="mt-1 text-sm text-slate-700">
                    {standard === 'us' ? 'European AQI' : 'US AQI'}:{' '}
                    <span className="font-semibold">
                      {standard === 'us'
                        ? (current?.european_aqi != null && Number.isFinite(current.european_aqi)
                            ? Math.round(current.european_aqi)
                            : 'Unavailable')
                        : (current?.us_aqi != null && Number.isFinite(current.us_aqi)
                            ? Math.round(current.us_aqi)
                            : 'Unavailable')}
                    </span>
                  </p>
                </div>
              </div>
            </div>
          </section>

          {selectedValue == null || !Number.isFinite(selectedValue) ? (
            <AirQualityUnavailableBanner reason="The air quality API did not return an AQI value for the selected standard at this location." />
          ) : null}

          <PollutantCards current={current} units={units} />

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <HealthGuidance category={category} standardLabel={standardLabel} />

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Wind className="h-4 w-4 text-purple-600" />
                <span>Data Source &amp; Notes</span>
              </h3>
              <ul className="mt-3 space-y-2 text-xs leading-relaxed text-slate-600">
                <li>
                  <span className="font-semibold text-slate-700">Source:</span>{' '}
                  {metadata?.source || 'Open-Meteo Air Quality API'} (CAMS European/global
                  atmospheric composition forecasts).
                </li>
                <li>
                  <span className="font-semibold text-slate-700">Last updated:</span>{' '}
                  {lastUpdated || current?.time || 'Unavailable'}
                </li>
                <li>
                  <span className="font-semibold text-slate-700">Resolution:</span>{' '}
                  {metadata?.model_resolution_note ||
                    'Modelled grid-cell forecast, not a street-level measurement or monitoring-station reading.'}
                </li>
                <li>
                  <span className="font-semibold text-slate-700">Missing values:</span>{' '}
                  {metadata?.missing_variables?.length
                    ? metadata.missing_variables.join(', ')
                    : 'None reported.'}
                </li>
              </ul>
            </section>
          </div>
        </div>
      )}
    </div>
  )
}

export default AirQualityPage
