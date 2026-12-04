import { useCallback, useEffect, useRef, useState } from 'react'
import { Droplets, MapPin } from 'lucide-react'
import FloodMap from './components/map/FloodMap'
import FloodIntelligencePanel from './components/flood/FloodIntelligencePanel'
import {
  DEFAULT_MAP_CENTER,
  DEFAULT_MAP_LAYERS,
  DEMO_DATASET,
  SAMPLE_FLOOD_ZONES,
} from './data/floodSampleData'
import { fetchLiveWeather } from './services/weatherApi'
import { fetchMangaluruWaterBodies } from './services/waterBodiesApi'
import { fetchNearestCoverage } from './services/geoApi'
import { findNearestZone } from './utils/geo'

// Demo datasets we can actually render on the map. The API names the dataset
// that applies at a point; if we hold no sample data for that id we show
// nothing rather than borrowing the Mangaluru zones for another dataset.
const DEMO_ZONES_BY_DATASET = {
  [DEMO_DATASET.id]: SAMPLE_FLOOD_ZONES,
}

const IDLE_COVERAGE = {
  status: 'idle',
  level: null,
  inBoundingBox: null,
  nearestLocation: null,
  nearestDistrict: null,
  demo: { applicable: false, datasetId: null },
}

function toCoverageState(payload) {
  const geographic = payload.geographic || {}
  const monitoring = payload.monitoring || {}
  const demo = payload.demo || {}
  const nearest = monitoring.nearestLocation

  return {
    status: 'ready',
    level: monitoring.level || 'none',
    inBoundingBox: geographic.inBoundingBox ?? null,
    nearestLocation: nearest
      ? {
          name: nearest.name,
          stateCode: nearest.stateCode,
          level: nearest.level,
          distanceKm: nearest.distanceKm,
        }
      : null,
    nearestDistrict: geographic.nearestRegisteredDistrict || null,
    // Radius and note stay on the API response; the UI reads names and
    // distances only, so they are not copied into component state.
    demo: {
      applicable: demo.applicable === true,
      datasetId: demo.datasetId ?? null,
    },
  }
}

/**
 * Turn an API result into the coverage state to store. The returned zone is only
 * non-null when the backend says demo data applies at that point.
 */
function resolveCoverage(result, candidateZone) {
  if (!result.success) {
    return {
      // The failure reason stays on the fetch result; state only records
      // that coverage could not be determined.
      coverage: { ...IDLE_COVERAGE, status: 'unavailable' },
      zone: null,
    }
  }

  const next = toCoverageState(result)
  const knownDataset = Boolean(DEMO_ZONES_BY_DATASET[next.demo.datasetId])
  return { coverage: next, zone: next.demo.applicable && knownDataset ? candidateZone : null }
}

export default function App() {
  // No zone is claimed until the backend confirms demo coverage for the point.
  const [selectedZone, setSelectedZone] = useState(null)
  const [inspectedPoint, setInspectedPoint] = useState(null)
  const [userLocation, setUserLocation] = useState(null)
  const [focusTarget, setFocusTarget] = useState(null)
  const [layers, setLayers] = useState(DEFAULT_MAP_LAYERS)

  const [liveWeather, setLiveWeather] = useState(null)
  const [weatherLoading, setWeatherLoading] = useState(true)
  const [weatherError, setWeatherError] = useState(null)
  const weatherAbortRef = useRef(null)

  const [coverage, setCoverage] = useState({ ...IDLE_COVERAGE, status: 'loading' })
  const coverageAbortRef = useRef(null)

  const [waterBodies, setWaterBodies] = useState([])
  const [waterBodiesState, setWaterBodiesState] = useState({
    loading: false,
    error: null,
    fromCache: false,
    loaded: false,
    count: 0,
  })
  const waterBodiesAbortRef = useRef(null)

  /**
   * Ask the backend what coverage applies at a point, then show a demo zone only
   * if the backend says demo data is applicable there. The candidate zone is
   * merely which sample zone to display; it never grants coverage by itself.
   */
  const applyCoverage = useCallback(async (lat, lng, candidateZone = null) => {
    coverageAbortRef.current?.abort()
    const controller = new AbortController()
    coverageAbortRef.current = controller

    // Enter loading with no stale coverage details and no demo claim.
    setCoverage({ ...IDLE_COVERAGE, status: 'loading' })
    setSelectedZone(null)

    const result = await fetchNearestCoverage(lat, lng, controller.signal)
    if (result.aborted) return

    const resolved = resolveCoverage(result, candidateZone)
    setCoverage(resolved.coverage)
    setSelectedZone(resolved.zone)
  }, [])

  const loadWeather = useCallback(async (lat, lng) => {
    // Abort any in-flight request for a previous location so it cannot
    // overwrite the result for this one.
    weatherAbortRef.current?.abort()
    const controller = new AbortController()
    weatherAbortRef.current = controller

    // Drop the previous location's data immediately so the UI never shows
    // stale weather while the new request is in flight.
    setLiveWeather(null)
    setWeatherError(null)
    setWeatherLoading(true)

    const result = await fetchLiveWeather(lat, lng, controller.signal)

    // If this request was superseded or aborted, do nothing: a newer
    // request (or unmount) owns the state now.
    if (controller.signal.aborted || result?.aborted) {
      return
    }

    setWeatherLoading(false)
    if (result?.success) {
      setLiveWeather(result)
      setWeatherError(null)
    } else {
      setLiveWeather(null)
      setWeatherError(result?.error || 'Unable to load live weather data.')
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
    coverageAbortRef.current = controller

    const origin = SAMPLE_FLOOD_ZONES[0]

    fetchLiveWeather(origin.lat, origin.lng, controller.signal).then((result) => {
      if (result.aborted || controller.signal.aborted) return
      setWeatherLoading(false)
      if (result.success) {
        setLiveWeather(result)
        setWeatherError(null)
      } else {
        setLiveWeather(null)
        setWeatherError(result.error)
      }
    })

    // Establish coverage for the default view from the API, not from a guess.
    fetchNearestCoverage(origin.lat, origin.lng, controller.signal).then((result) => {
      if (result.aborted || controller.signal.aborted) return
      const resolved = resolveCoverage(result, origin)
      setCoverage(resolved.coverage)
      setSelectedZone(resolved.zone)
    })

    return () => {
      controller.abort()
      weatherAbortRef.current?.abort()
      coverageAbortRef.current?.abort()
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
      setFocusTarget({ lat: zone.lat, lng: zone.lng, zoom: 14 })
      loadWeather(zone.lat, zone.lng)
      applyCoverage(zone.lat, zone.lng, zone)
    },
    [applyCoverage, loadWeather]
  )

  const handleInspectPoint = useCallback(
    (coords) => {
      const { zone } = findNearestZone(coords.lat, coords.lng, SAMPLE_FLOOD_ZONES)

      setInspectedPoint({
        lat: coords.lat,
        lng: coords.lng,
        label: 'Selected Map Point',
        source: 'map-click',
      })
      loadWeather(coords.lat, coords.lng)
      applyCoverage(coords.lat, coords.lng, zone)
    },
    [applyCoverage, loadWeather]
  )

  const handleUserLocated = useCallback(
    (location) => {
      setUserLocation(location)

      const { zone } = findNearestZone(location.lat, location.lng, SAMPLE_FLOOD_ZONES)

      setInspectedPoint({
        lat: location.lat,
        lng: location.lng,
        label: 'Your Geolocation',
        source: 'geolocation',
      })
      loadWeather(location.lat, location.lng)
      applyCoverage(location.lat, location.lng, zone)
    },
    [applyCoverage, loadWeather]
  )

  const handleResetView = useCallback(() => {
    setInspectedPoint(null)
    loadWeather(SAMPLE_FLOOD_ZONES[0].lat, SAMPLE_FLOOD_ZONES[0].lng)
    applyCoverage(
      SAMPLE_FLOOD_ZONES[0].lat,
      SAMPLE_FLOOD_ZONES[0].lng,
      SAMPLE_FLOOD_ZONES[0]
    )
  }, [applyCoverage, loadWeather])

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
            liveWeather={liveWeather}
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
            coverage={coverage}
            demoDataset={DEMO_DATASET}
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
