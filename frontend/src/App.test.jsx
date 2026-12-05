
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

// The Leaflet map is not under test and cannot mount meaningfully in jsdom.
vi.mock('./components/map/FloodMap', () => ({
  default: ({ onInspectPoint }) => (
    <div>
      <button
        type="button"
        onClick={() => onInspectPoint({ lat: 13.2, lng: 74.856 })}
      >
        inspect-outside-coverage
      </button>

      <button
        type="button"
        onClick={() => onInspectPoint({ lat: 12.9141, lng: 74.856 })}
      >
        inspect-demo-centre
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

beforeEach(() => {
  fetchNearestCoverage.mockReset()
  fetchLiveWeather.mockReset()
  fetchMangaluruWaterBodies.mockReset()

  fetchLiveWeather.mockResolvedValue({
    success: false,
    error: 'weather offline',
  })

  fetchMangaluruWaterBodies.mockResolvedValue({
    success: true,
    features: [],
    fromCache: false,
  })
})

function renderFloodApp() {
  render(<App />)

  fireEvent.click(
    screen.getByRole('button', { name: /explore flood intelligence/i })
  )
}

describe('coverage transitions', () => {
  it('shows no sample metrics before the coverage API responds', async () => {
    let resolveCoverage

    fetchNearestCoverage.mockReturnValue(
      new Promise((resolve) => {
        resolveCoverage = resolve
      })
    )

    renderFloodApp()

    expect(screen.getByText('Checking coverage')).toBeInTheDocument()
    expect(screen.queryByText('Sample Flood Risk Index')).not.toBeInTheDocument()
    expect(screen.queryByText('1-Hour Rainfall')).not.toBeInTheDocument()

    resolveCoverage(DEMO_RESULT)

    await waitFor(() => {
      expect(screen.getByText('Sample Flood Risk Index')).toBeInTheDocument()
    })
  })

  it('hides sample data when clicking outside demo coverage', async () => {
    fetchNearestCoverage
      .mockResolvedValueOnce(DEMO_RESULT)
      .mockResolvedValueOnce(OUTSIDE_RESULT)

    renderFloodApp()

    await waitFor(() => {
      expect(screen.getByText('Sample Flood Risk Index')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByText('inspect-outside-coverage'))

    await waitFor(() => {
      expect(screen.getByText('No flood data at this point')).toBeInTheDocument()
    })

    expect(screen.queryByText('Sample Flood Risk Index')).not.toBeInTheDocument()
    expect(screen.queryByText('1-Hour Rainfall')).not.toBeInTheDocument()
    expect(screen.queryByText('Flood Readiness Guidance')).not.toBeInTheDocument()
  })

  it('restores sample data when returning to a Mangaluru demo location', async () => {
    fetchNearestCoverage
      .mockResolvedValueOnce(DEMO_RESULT)
      .mockResolvedValueOnce(OUTSIDE_RESULT)
      .mockResolvedValueOnce(DEMO_RESULT)

    renderFloodApp()

    await waitFor(() => {
      expect(screen.getByText('Sample Flood Risk Index')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByText('inspect-outside-coverage'))

    await waitFor(() => {
      expect(screen.getByText('No flood data at this point')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByText('inspect-demo-centre'))

    await waitFor(() => {
      expect(screen.getByText('Sample Flood Risk Index')).toBeInTheDocument()
    })
  })
})
