import { useCallback, useEffect, useMemo, useState } from 'react'
import { MapPin } from 'lucide-react'
import FloodMap from '../../components/map/FloodMap'
import { DEFAULT_MAP_CENTER } from '../../data/floodSampleData'
import { fetchWeatherByCoords } from '../../services/weatherApi'
import { assessHeatRisk, buildHeatRecommendations } from './heatRiskEngine'
import { HeatMapLayer } from './components/HeatMapLayer'
import { HeatMapLegend } from './components/HeatMapLegend'
import { HeatRiskBanner } from './components/HeatRiskBanner'
import { LocationControls } from './components/LocationControls'
import { RiskBreakdownPanel } from './components/RiskBreakdownPanel'
import { SafetyRecommendations } from './components/SafetyRecommendations'
import { HeatErrorState, HeatLoadingState, HeatUnavailableBanner } from './components/StateFeedback'
import { WeatherMetricsGrid } from './components/WeatherMetricsGrid'
import './heat.css'

// Default coordinates only pick an initial map/weather point; readings come live from /api/weather.
const INITIAL_COORDS = { lat: 28.6139, lon: 77.209 }
const EMPTY_UNITS = {}
const EMPTY_FLOOD_ZONES = []
const EMPTY_WATER_BODIES = []
const EMPTY_WATER_BODIES_STATE = {
  loading: false,
  error: null,
  fromCache: false,
  loaded: false,
  count: 0,
}
const INITIAL_HEAT_MAP_LAYERS = {
  floodMarkers: false,
  riskZones: false,
  waterloggingHotspots: false,
  waterBodies: false,
  userLocation: true,
}

export function HeatIntelligencePage() {
  const [coords, setCoords] = useState(INITIAL_COORDS)
  const [focusTarget, setFocusTarget] = useState({
    lat: INITIAL_COORDS.lat,
    lng: INITIAL_COORDS.lon,
    zoom: 12,
  })
  const [userLocation, setUserLocation] = useState(null)
  const [mapLayers, setMapLayers] = useState(INITIAL_HEAT_MAP_LAYERS)
  const [refreshTick, setRefreshTick] = useState(0)
  const [state, setState] = useState({
    status: 'loading',
    data: null,
    error: '',
    lastFetchedAt: null,
  })

  useEffect(() => {
    const controller = new AbortController()

    async function loadWeather() {
      setState((prev) => ({
        ...prev,
        status: 'loading',
        error: '',
      }))

      try {
        const payload = await fetchWeatherByCoords(coords.lat, coords.lon, {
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
          error: err?.message || 'Unexpected error while fetching weather readings.',
          lastFetchedAt: null,
        })
      }
    }

    loadWeather()
    return () => controller.abort()
  }, [coords.lat, coords.lon, refreshTick])

  const handleRefresh = useCallback(() => {
    setRefreshTick((tick) => tick + 1)
  }, [])

  const handleSelectCoords = useCallback((nextCoords, zoom = 12) => {
    const lat = Number(nextCoords.lat)
    const lon = Number(nextCoords.lon)
    setCoords({ lat, lon })
    setFocusTarget({ lat, lng: lon, zoom })
  }, [])

  const handleMapInspectPoint = useCallback(
    (point) => {
      if (!point) return
      handleSelectCoords({ lat: point.lat, lon: point.lng }, 13)
    },
    [handleSelectCoords],
  )

  const handleUserLocated = useCallback((location) => {
    if (!location) return
    const nextLat = Number(location.lat.toFixed(4))
    const nextLon = Number(location.lng.toFixed(4))
    setUserLocation(location)
    setCoords({ lat: nextLat, lon: nextLon })
  }, [])

  const handleResetView = useCallback(() => {
    setCoords({ lat: DEFAULT_MAP_CENTER.lat, lon: DEFAULT_MAP_CENTER.lng })
  }, [])

  const handleToggleLayer = useCallback((layerKey) => {
    setMapLayers((prev) => ({
      ...prev,
      [layerKey]: !prev[layerKey],
    }))
  }, [])

  const currentWeather = state.data?.current_weather ?? null
  const units = state.data?.units ?? EMPTY_UNITS
  const resolvedLocation = state.data?.location ?? null

  const assessment = useMemo(() => {
    if (!currentWeather) return null
    return assessHeatRisk(currentWeather, units)
  }, [currentWeather, units])

  const recommendations = useMemo(() => {
    if (!assessment) return []
    return buildHeatRecommendations(assessment, currentWeather)
  }, [assessment, currentWeather])

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-amber-700">
            Heat Intelligence Module
          </p>
          <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Hyperlocal Heat Exposure &amp; Safety
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Real-time weather readings via Open-Meteo with an interactive exposure map and
            explainable heuristic heat-risk indicator.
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
        onSelectCoords={handleSelectCoords}
        onRefresh={handleRefresh}
      />

      <section
        aria-label="Interactive Heat Exposure Map"
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
      >
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <MapPin className="h-4 w-4 text-amber-600" />
              <span>Interactive Heat Exposure Map</span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Click anywhere on the map or pick a reference pin to inspect live heat exposure, or
              use zoom, pan, and Locate Me controls.
            </p>
          </div>

          <span className="inline-flex w-fit items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700">
            Active point: {coords.lat.toFixed(4)}, {coords.lon.toFixed(4)}
          </span>
        </div>

        <div className="heat-intelligence-map h-[360px] w-full sm:h-[420px] lg:h-[460px]">
          <FloodMap
            zones={EMPTY_FLOOD_ZONES}
            waterBodies={EMPTY_WATER_BODIES}
            waterBodiesState={EMPTY_WATER_BODIES_STATE}
            selectedZoneId={null}
            inspectedPoint={null}
            userLocation={userLocation}
            focusTarget={focusTarget}
            layers={mapLayers}
            onToggleLayer={handleToggleLayer}
            onInspectPoint={handleMapInspectPoint}
            onUserLocated={handleUserLocated}
            onResetView={handleResetView}
          >
            <HeatMapLayer
              coords={coords}
              resolvedLocation={resolvedLocation}
              currentWeather={currentWeather}
              units={units}
              assessment={assessment}
              loading={state.status === 'loading'}
              error={state.status === 'error' ? state.error : ''}
              onSelectPoint={handleSelectCoords}
            />
            <HeatMapLegend />
          </FloodMap>
        </div>
      </section>

      {state.status === 'loading' && <HeatLoadingState />}

      {state.status === 'error' && (
        <HeatErrorState errorMessage={state.error} onRetry={handleRefresh} />
      )}

      {state.status === 'success' && currentWeather && (
        <div className="space-y-5">
          {assessment?.status === 'unavailable' ? (
            <HeatUnavailableBanner reason={assessment.reason} />
          ) : (
            <HeatRiskBanner assessment={assessment} />
          )}

          <WeatherMetricsGrid currentWeather={currentWeather} units={units} />

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <RiskBreakdownPanel assessment={assessment} />
            <SafetyRecommendations recommendations={recommendations} />
          </div>
        </div>
      )}
    </div>
  )
}
