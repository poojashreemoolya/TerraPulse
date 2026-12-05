
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'

vi.mock('./services/geoApi', () => ({
  fetchNearestCoverage: vi.fn(),
}))

vi.mock('./services/weatherApi', () => ({
  fetchLiveWeather: vi.fn(),
}))

vi.mock('./services/waterBodiesApi', () => ({
  fetchMangaluruWaterBodies: vi.fn(),
}))

vi.mock('./components/map/FloodMap', () => ({
  default: ({ onInspectPoint }) => (
    <div>
      <button
        type="button"
        onClick={() => onInspectPoint({ lat: 13.2, lng: 74.856 })}
      >
        inspect-outside-coverage
      </button>
    </div>
  ),
}))

import App from './App'
import { fetchNearestCoverage } from './services/geoApi'
import { fetchLiveWeather } from './services/weatherApi'
import { fetchMangaluruWaterBodies } from './services/waterBodiesApi'

const DEMO_RESULT = {
  success: true,
  geographic: {
    inBoundingBox: true,
    nearestRegisteredDistrict: {
      code: 'KA-DAKSHINA-KANNADA',
      name: 'Dakshina Kannada',
      stateCode: 'KA',
      distanceKm: 0,
    },
  },
  monitoring: {
    level: 'demo',
    withinRadius: true,
    nearestLocation: {
      id: 'mng-mangaluru',
      name: 'Mangaluru',
      stateCode: 'KA',
      level: 'demo',
      coverageRadiusKm: 25,
      distanceKm: 0,
    },
  },
  demo: {
    applicable: true,
    datasetId: 'mangaluru-demo',
  },
}

const OUTSIDE_RESULT = {
  success: true,
  geographic: DEMO_RESULT.geographic,
  monitoring: {
    level: 'none',
    withinRadius: false,
    nearestLocation: {
      ...DEMO_RESULT.monitoring.nearestLocation,
      distanceKm: 31.85,
    },
  },
  demo: {
    applicable: false,
    datasetId: null,
  },
}

const LIVE_WEATHER = {
  success: true,
  location: {
    latitude: 12.9,
    longitude: 74.85,
    timezone: 'Asia/Kolkata',
  },
  current: {
    rain: 1.4,
    precipitation: 1.6,
    temperature_2m: 27,
    relative_humidity_2m: 80,
  },
  units: { rain: 'mm' },
  rainfall: {
    last1hMm: 2,
    last24hMm: 10,
    unit: 'mm',
    observedAt: '2026-12-04T14:30',
    basis: 'Open-Meteo',
  },
  hourlyForecast: [
    {
      time: '2026-12-04T14:00',
      precipitationMm: 2,
      rainMm: 1.8,
      probabilityPct: 13,
    },
  ],
  dailyForecast: [
    {
      date: '2026-12-04',
      totalMm: 12.25,
      probabilityMaxPct: 76,
    },
  ],
  source: { provider: 'Open-Meteo' },
  updatedAt: '2026-12-04T14:35:00Z',
}

beforeEach(() => {
  fetchNearestCoverage.mockReset()
  fetchLiveWeather.mockReset()
  fetchMangaluruWaterBodies.mockReset()

  fetchMangaluruWaterBodies.mockResolvedValue({
    success: true,
    features: [],
    fromCache: false,
  })
})

function renderFloodApp() {
  render(<App />)

  fireEvent.click(
    screen.getByRole('button', { name: 'Flood Intelligence' })
  )
}

describe('stale weather handling', () => {
  it('clears the live rainfall card while a new location loads', async () => {
    let resolveFirst
    let resolveSecond

    fetchLiveWeather
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveFirst = resolve
        })
      )
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveSecond = resolve
        })
      )

    fetchNearestCoverage
      .mockResolvedValueOnce(DEMO_RESULT)
      .mockResolvedValueOnce(OUTSIDE_RESULT)

    renderFloodApp()

    await waitFor(() => {
      expect(resolveFirst).toBeDefined()
    })

    resolveFirst(LIVE_WEATHER)

    await waitFor(() => {
      expect(
        screen.getByText('Live rainfall (Open-Meteo)')
      ).toBeInTheDocument()
    })

    fireEvent.click(screen.getByText('inspect-outside-coverage'))

    expect(
      screen.queryByText('Live rainfall (Open-Meteo)')
    ).not.toBeInTheDocument()

    await waitFor(() => {
      expect(resolveSecond).toBeDefined()
    })

    resolveSecond({
      ...LIVE_WEATHER,
      location: {
        latitude: 13.2,
        longitude: 74.856,
        timezone: 'Asia/Kolkata',
      },
    })

    await waitFor(() => {
      expect(
        screen.getByText('Live rainfall (Open-Meteo)')
      ).toBeInTheDocument()
    })
  })
})
