import { useCallback, useEffect, useRef, useState } from 'react'
import { Droplets, MapPin } from 'lucide-react'
import FloodMap from './components/map/FloodMap'
import FloodIntelligencePanel from './components/flood/FloodIntelligencePanel'
import {
  DEFAULT_MAP_CENTER,
  DEFAULT_MAP_LAYERS,
  SAMPLE_FLOOD_ZONES,
} from './data/floodSampleData'
import { fetchLiveWeather } from './services/weatherApi'
import { fetchMangaluruWaterBodies } from './services/waterBodiesApi'

function findNearestZone(lat, lng, zones) {
  if (!zones.length) return null
  let nearest = zones[0]
  let minDistSq = (zones[0].lat - lat) ** 2 + (zones[0].lng - lng) ** 2

  for (let i = 1; i < zones.length; i += 1) {
    const distSq = (zones[i].lat - lat) ** 2 + (zones[i].lng - lng) ** 2
    if (distSq < minDistSq) {
      minDistSq = distSq
      nearest = zones[i]
    }
  }
  return nearest
}

export default function App() {
  const [selectedZone, setSelectedZone] = useState(SAMPLE_FLOOD_ZONES[0])
  const [inspectedPoint, setInspectedPoint] = useState(null)
  const [userLocation, setUserLocation] = useState(null)
  const [focusTarget, setFocusTarget] = useState(null)
  const [layers, setLayers] = useState(DEFAULT_MAP_LAYERS)

  const [liveWeather, setLiveWeather] = useState(null)
  const [weatherLoading, setWeatherLoading] = useState(true)
  const [weatherError, setWeatherError] = useState(null)
  const weatherAbortRef = useRef(null)

  const [waterBodies, setWaterBodies] = useState([])
  const [waterBodiesState, setWaterBodiesState] = useState({
    loading: false,
    error: null,
    fromCache: false,
    loaded: false,
    count: 0,
  })
  const waterBodiesAbortRef = useRef(null)

  const loadWeather = useCallback(async (lat, lng) => {
    weatherAbortRef.current?.abort()
    const controller = new AbortController()
    weatherAbortRef.current = controller

    setWeatherLoading(true)
    setWeatherError(null)

    const result = await fetchLiveWeather(lat, lng, controller.signal)
    if (result.aborted) return

    setWeatherLoading(false)
    if (result.success) {
      setLiveWeather(result)
      setWeatherError(null)
    } else {
      setLiveWeather(null)
      setWeatherError(result.error)
    }
  }, [])

  const loadWaterBodies = useCallback(async ({ forceRefresh = false } = {}) => {
    waterBodiesAbortRef.current?.abort()
    const controller = new AbortController()
    waterBodiesAbortRef.current = controller

    setWaterBodiesState((prev) => ({
      ...prev,
      loading: true,
      error: null,
    }))

    const result = await fetchMangaluruWaterBodies({
      signal: controller.signal,
      forceRefresh,
    })
    if (result.aborted) return

    if (result.success) {
      setWaterBodies(result.features)
      setWaterBodiesState({
        loading: false,
        error: null,
        fromCache: Boolean(result.fromCache),
        loaded: true,
        count: result.features.length,
      })
    } else {
      setWaterBodiesState((prev) => ({
        ...prev,
        loading: false,
        error: result.error || 'Failed to load water bodies.',
      }))
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    weatherAbortRef.current = controller

    fetchLiveWeather(
      SAMPLE_FLOOD_ZONES[0].lat,
      SAMPLE_FLOOD_ZONES[0].lng,
      controller.signal
    ).then((result) => {
      if (result.aborted) return
      setWeatherLoading(false)
      if (result.success) {
        setLiveWeather(result)
        setWeatherError(null)
      } else {
        setLiveWeather(null)
        setWeatherError(result.error)
      }
    })

    return () => {
      controller.abort()
      waterBodiesAbortRef.current?.abort()
    }
  }, [])

  const handleToggleLayer = useCallback(
    (layerKey) => {
      const nextEnabled = !layers[layerKey]

      setLayers((prev) => ({
        ...prev,
        [layerKey]: nextEnabled,
      }))

      if (layerKey === 'waterBodies') {
        if (nextEnabled) {
          if (!waterBodiesState.loaded && !waterBodiesState.loading) {
            loadWaterBodies()
          }
        } else if (waterBodiesState.loading) {
          waterBodiesAbortRef.current?.abort()
          setWaterBodiesState((prev) => ({
            ...prev,
            loading: false,
          }))
        }
      }
    },
    [layers, loadWaterBodies, waterBodiesState.loaded, waterBodiesState.loading]
  )

  const handleRetryWaterBodies = useCallback(() => {
    loadWaterBodies({ forceRefresh: true })
  }, [loadWaterBodies])

  const handleSelectZone = useCallback(
    (zone) => {
      setInspectedPoint(null)
      setSelectedZone(zone)
      setFocusTarget({ lat: zone.lat, lng: zone.lng, zoom: 14 })
      loadWeather(zone.lat, zone.lng)
    },
    [loadWeather]
  )

  const handleInspectPoint = useCallback(
    (coords) => {
      const nearest = findNearestZone(coords.lat, coords.lng, SAMPLE_FLOOD_ZONES)
      if (nearest) setSelectedZone(nearest)
      setInspectedPoint({
        lat: coords.lat,
        lng: coords.lng,
        label: 'Selected Map Point',
        source: 'map-click',
      })
      loadWeather(coords.lat, coords.lng)
    },
    [loadWeather]
  )

  const handleUserLocated = useCallback(
    (location) => {
      setUserLocation(location)
      const nearest = findNearestZone(
        location.lat,
        location.lng,
        SAMPLE_FLOOD_ZONES
      )
      if (nearest) setSelectedZone(nearest)
      setInspectedPoint({
        lat: location.lat,
        lng: location.lng,
        label: 'Your Geolocation',
        source: 'geolocation',
      })
      loadWeather(location.lat, location.lng)
    },
    [loadWeather]
  )

  const handleResetView = useCallback(() => {
    setInspectedPoint(null)
    setSelectedZone(SAMPLE_FLOOD_ZONES[0])
    loadWeather(SAMPLE_FLOOD_ZONES[0].lat, SAMPLE_FLOOD_ZONES[0].lng)
  }, [loadWeather])

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 lg:h-screen lg:overflow-hidden">
      {/* Top application bar */}
      <header className="border-b border-slate-200 bg-white px-4 py-3 shadow-2xs sm:px-6">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-blue-700 text-white shadow-sm">
              <Droplets className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
                  TerraPulse
                </h1>
                <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 ring-1 ring-sky-200">
                  Flood Intelligence &amp; Map
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Hyperlocal climate readiness &amp; flood-risk awareness
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 font-medium text-slate-700">
              <MapPin className="h-3.5 w-3.5 text-sky-600" />
              {DEFAULT_MAP_CENTER.name} ({DEFAULT_MAP_CENTER.lat.toFixed(4)},{' '}
              {DEFAULT_MAP_CENTER.lng.toFixed(4)})
            </span>
          </div>
        </div>
      </header>

      {/* Main responsive workspace: Map + Flood Intelligence Panel */}
      <main className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-4 p-3 sm:p-4 lg:min-h-0 lg:flex-row">
        <section
          aria-label="Interactive Flood Risk Map"
          className="h-[55vh] min-h-[380px] w-full lg:h-full lg:flex-1"
        >
          <FloodMap
            zones={SAMPLE_FLOOD_ZONES}
            waterBodies={waterBodies}
            waterBodiesState={waterBodiesState}
            onRetryWaterBodies={handleRetryWaterBodies}
            selectedZoneId={selectedZone?.id}
            inspectedPoint={inspectedPoint}
            userLocation={userLocation}
            focusTarget={focusTarget}
            layers={layers}
            onToggleLayer={handleToggleLayer}
            onSelectZone={handleSelectZone}
            onInspectPoint={handleInspectPoint}
            onUserLocated={handleUserLocated}
            onResetView={handleResetView}
          />
        </section>

        <section
          aria-label="Flood Intelligence Panel"
          className="w-full lg:h-full lg:w-[400px] xl:w-[430px]"
        >
          <FloodIntelligencePanel
            zones={SAMPLE_FLOOD_ZONES}
            selectedZone={selectedZone}
            inspectedPoint={inspectedPoint}
            liveWeather={liveWeather}
            weatherLoading={weatherLoading}
            weatherError={weatherError}
            onSelectZone={handleSelectZone}
          />
        </section>
      </main>
    </div>
  )
}
