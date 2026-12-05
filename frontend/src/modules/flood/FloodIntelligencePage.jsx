
import { useCallback, useEffect, useRef, useState } from 'react'
import { MapPin } from 'lucide-react'
import FloodMap from '../../components/map/FloodMap'
import FloodIntelligencePanel from '../../components/flood/FloodIntelligencePanel'
import {
  DEFAULT_MAP_CENTER,
  DEFAULT_MAP_LAYERS,
  DEMO_DATASET,
  SAMPLE_FLOOD_ZONES,
} from '../../data/floodSampleData'
import { fetchLiveWeather } from '../../services/weatherApi'
import { fetchMangaluruWaterBodies } from '../../services/waterBodiesApi'
import { fetchNearestCoverage } from '../../services/geoApi'
import { findNearestZone } from '../../utils/geo'

const DEMO_ZONES_BY_DATASET = {
  [DEMO_DATASET.id]: SAMPLE_FLOOD_ZONES,
}

const IDLE_COVERAGE = {
  status: 'idle',
  level: null,
  inBoundingBox: null,
  nearestLocation: null,
  nearestDistrict: null,
  demo: {
    applicable: false,
    datasetId: null,
  },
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
    demo: {
      applicable: demo.applicable === true,
      datasetId: demo.datasetId ?? null,
    },
  }
}

function resolveCoverage(result, candidateZone) {
  if (!result.success) {
    return {
      coverage: {
        ...IDLE_COVERAGE,
        status: 'unavailable',
      },
      zone: null,
    }
  }

  const next = toCoverageState(result)
  const knownDataset = Boolean(
    DEMO_ZONES_BY_DATASET[next.demo.datasetId]
  )

  return {
    coverage: next,
    zone:
      next.demo.applicable && knownDataset
        ? candidateZone
        : null,
  }
}

export default function FloodIntelligencePage() {
  const [selectedZone, setSelectedZone] = useState(null)
  const [inspectedPoint, setInspectedPoint] = useState(null)
  const [userLocation, setUserLocation] = useState(null)
  const [focusTarget, setFocusTarget] = useState(null)
  const [layers, setLayers] = useState(DEFAULT_MAP_LAYERS)

  const [coverage, setCoverage] = useState({
    ...IDLE_COVERAGE,
    status: 'loading',
  })
  const coverageAbortRef = useRef(null)
  const coverageRequestIdRef = useRef(0)

  const [liveWeather, setLiveWeather] = useState(null)
  const [weatherLoading, setWeatherLoading] = useState(true)
  const [weatherError, setWeatherError] = useState(null)
  const weatherAbortRef = useRef(null)
  const weatherRequestIdRef = useRef(0)

  const [waterBodies, setWaterBodies] = useState([])
  const [waterBodiesState, setWaterBodiesState] = useState({
    loading: false,
    error: null,
    fromCache: false,
    loaded: false,
    count: 0,
  })
  const waterBodiesAbortRef = useRef(null)

  // Check backend coverage before displaying any sample flood-risk data.
  const applyCoverage = useCallback(async (lat, lng, candidateZone = null) => {
    coverageAbortRef.current?.abort()

    const controller = new AbortController()
    coverageAbortRef.current = controller
    const requestId = ++coverageRequestIdRef.current

    setCoverage((prev) =>
      prev?.status === 'ready'
        ? prev
        : { ...IDLE_COVERAGE, status: 'loading' }
    )

    const result = await fetchNearestCoverage(
      lat,
      lng,
      controller.signal
    )

    if (
      controller.signal.aborted ||
      result?.aborted ||
      requestId !== coverageRequestIdRef.current
    ) {
      return
    }

    const resolved = resolveCoverage(result, candidateZone)

    setCoverage(resolved.coverage)
    setSelectedZone(resolved.zone)
  }, [])

  // Load live weather for the currently selected map location.
  const loadWeather = useCallback(async (lat, lng) => {
    weatherAbortRef.current?.abort()

    const controller = new AbortController()
    weatherAbortRef.current = controller
    const requestId = ++weatherRequestIdRef.current

    setLiveWeather(null)
    setWeatherLoading(true)
    setWeatherError(null)

    const result = await fetchLiveWeather(
      lat,
      lng,
      controller.signal
    )

    if (
      controller.signal.aborted ||
      result?.aborted ||
      requestId !== weatherRequestIdRef.current
    ) {
      return
    }

    setWeatherLoading(false)

    if (result?.success) {
      setLiveWeather(result)
      setWeatherError(null)
    } else {
      setLiveWeather(null)
      setWeatherError(
        result?.error || 'Unable to load live weather data.'
      )
    }
  }, [])

  // Load OpenStreetMap water-body data when requested.
  const loadWaterBodies = useCallback(
    async ({ forceRefresh = false } = {}) => {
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

      if (controller.signal.aborted || result.aborted) return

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
    },
    []
  )

  // Initial coverage and weather checks for the default Mangaluru map point.
  useEffect(() => {
    const origin = SAMPLE_FLOOD_ZONES[0]

    const weatherController = new AbortController()
    const coverageController = new AbortController()
    weatherAbortRef.current = weatherController
    coverageAbortRef.current = coverageController

    let cancelled = false

    fetchLiveWeather(
      origin.lat,
      origin.lng,
      weatherController.signal
    ).then((result) => {
      if (
        cancelled ||
        weatherController.signal.aborted ||
        result?.aborted
      ) {
        return
      }

      setWeatherLoading(false)

      if (result?.success) {
        setLiveWeather(result)
        setWeatherError(null)
      } else {
        setLiveWeather(null)
        setWeatherError(
          result?.error || 'Unable to load live weather data.'
        )
      }
    })

    fetchNearestCoverage(
      origin.lat,
      origin.lng,
      coverageController.signal
    ).then((result) => {
      if (
        cancelled ||
        coverageController.signal.aborted ||
        result?.aborted
      ) {
        return
      }

      const resolved = resolveCoverage(result, origin)

      setCoverage(resolved.coverage)
      setSelectedZone(resolved.zone)
    })

    return () => {
      cancelled = true
      weatherController.abort()
      coverageController.abort()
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
    [
      layers,
      loadWaterBodies,
      waterBodiesState.loaded,
      waterBodiesState.loading,
    ]
  )

  const handleRetryWaterBodies = useCallback(() => {
    loadWaterBodies({ forceRefresh: true })
  }, [loadWaterBodies])

  const handleSelectZone = useCallback(
    (zone) => {
      setInspectedPoint(null)
      setFocusTarget({
        lat: zone.lat,
        lng: zone.lng,
        zoom: 14,
      })

      loadWeather(zone.lat, zone.lng)
      applyCoverage(zone.lat, zone.lng, zone)
    },
    [applyCoverage, loadWeather]
  )

  const handleInspectPoint = useCallback(
    (coords) => {
      const nearest = findNearestZone(
        coords.lat,
        coords.lng,
        SAMPLE_FLOOD_ZONES
      )

      setInspectedPoint({
        lat: coords.lat,
        lng: coords.lng,
        label: 'Selected Map Point',
        source: 'map-click',
      })

      loadWeather(coords.lat, coords.lng)
      applyCoverage(coords.lat, coords.lng, nearest?.zone || null)
    },
    [applyCoverage, loadWeather]
  )

  const handleUserLocated = useCallback(
    (location) => {
      setUserLocation(location)

      const nearest = findNearestZone(
        location.lat,
        location.lng,
        SAMPLE_FLOOD_ZONES
      )

      setInspectedPoint({
        lat: location.lat,
        lng: location.lng,
        label: 'Your Geolocation',
        source: 'geolocation',
      })

      loadWeather(location.lat, location.lng)
      applyCoverage(
        location.lat,
        location.lng,
        nearest?.zone || null
      )
    },
    [applyCoverage, loadWeather]
  )

  const handleResetView = useCallback(() => {
    const origin = SAMPLE_FLOOD_ZONES[0]

    setInspectedPoint(null)
    setUserLocation(null)
    setFocusTarget({
      lat: origin.lat,
      lng: origin.lng,
      zoom: 14,
    })

    loadWeather(origin.lat, origin.lng)
    applyCoverage(origin.lat, origin.lng, origin)
  }, [applyCoverage, loadWeather])

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col gap-4 lg:overflow-hidden">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-sky-700">
            Flood Intelligence Module
          </p>
          <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Hyperlocal Flood Risk &amp; Map
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Interactive flood zones, OpenStreetMap water bodies and live weather readiness.
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700">
          <MapPin className="h-3.5 w-3.5 text-sky-600" />
          {DEFAULT_MAP_CENTER.name} (
          {DEFAULT_MAP_CENTER.lat.toFixed(4)},{' '}
          {DEFAULT_MAP_CENTER.lng.toFixed(4)})
        </span>
      </div>

      <div className="flex w-full flex-1 flex-col gap-4 lg:min-h-0 lg:flex-row">
        <section
          aria-label="Interactive Flood Risk Map"
          className="h-[55vh] min-h-[380px] w-full lg:h-auto lg:flex-1"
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
      </div>
    </div>
  )
}
