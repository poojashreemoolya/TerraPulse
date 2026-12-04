import { useCallback, useEffect, useMemo, useState } from 'react'
import { fetchWeatherByCoords } from '../../services/weatherApi'
import { assessHeatRisk, buildHeatRecommendations } from './heatRiskEngine'
import { HeatRiskBanner } from './components/HeatRiskBanner'
import { LocationControls } from './components/LocationControls'
import { RiskBreakdownPanel } from './components/RiskBreakdownPanel'
import { SafetyRecommendations } from './components/SafetyRecommendations'
import { HeatErrorState, HeatLoadingState, HeatUnavailableBanner } from './components/StateFeedback'
import { WeatherMetricsGrid } from './components/WeatherMetricsGrid'

// Default coordinates only pick an initial map/weather point; readings come live from /api/weather.
const INITIAL_COORDS = { lat: 28.6139, lon: 77.209 }
const EMPTY_UNITS = {}

export function HeatIntelligencePage() {
  const [coords, setCoords] = useState(INITIAL_COORDS)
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
            Real-time weather readings via Open-Meteo with an explainable heuristic heat-risk
            indicator.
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
