import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'

import FloodIntelligencePanel from './FloodIntelligencePanel'
import { SAMPLE_FLOOD_ZONES } from '../../data/floodSampleData'

const INSPECTED_POINT = { lat: 13.2, lng: 74.856, label: 'Selected Map Point', source: 'map-click' }

const OUT_OF_COVERAGE = {
  status: 'ready',
  level: 'none',
  inBoundingBox: true,
  nearestLocation: { name: 'Mangaluru', stateCode: 'KA', level: 'demo', distanceKm: 31.85 },
  nearestDistrict: { name: 'Dakshina Kannada', stateCode: 'KA', distanceKm: 0 },
  demo: { applicable: false, datasetId: null },
}

const LIVE_WEATHER = {
  success: true,
  location: { latitude: 13.2, longitude: 74.856, timezone: 'Asia/Kolkata' },
  current: { rain: 1.4, precipitation: 1.6, temperature_2m: 27.4, relative_humidity_2m: 81 },
  units: { rain: 'mm' },
  rainfall: {
    last1hMm: 2.0,
    last24hMm: 10.0,
    unit: 'mm',
    observedAt: '2026-12-04T14:30',
    basis: 'Open-Meteo hourly precipitation',
  },
  hourlyForecast: [
    { time: '2026-12-04T14:00', precipitationMm: 2.0, rainMm: 1.8, probabilityPct: 13 },
    { time: '2026-12-04T15:00', precipitationMm: 0.0, rainMm: 0.0, probabilityPct: 16 },
  ],
  dailyForecast: [
    { date: '2026-12-04', totalMm: 12.25, probabilityMaxPct: 76 },
  ],
  source: { provider: 'Open-Meteo' },
  updatedAt: '2026-12-04T14:35:00Z',
}

describe('live rainfall card', () => {
  it('renders accumulation, forecast and source with mocked weather data', () => {
    render(
      <FloodIntelligencePanel
        zones={SAMPLE_FLOOD_ZONES}
        selectedZone={null}
        inspectedPoint={INSPECTED_POINT}
        coverage={OUT_OF_COVERAGE}
        demoDataset={SAMPLE_FLOOD_ZONES.length ? { id: 'mangaluru-demo', label: 'Mangaluru demo dataset' } : null}
        liveWeather={LIVE_WEATHER}
        weatherLoading={false}
        weatherError={null}
        onSelectZone={() => {}}
      />
    )

    expect(screen.getByText('Live rainfall (Open-Meteo)')).toBeInTheDocument()
    expect(screen.getByText('Last 1 hour')).toBeInTheDocument()
    expect(screen.getByText(/2\s*mm/)).toBeInTheDocument()
    expect(screen.getByText('Last 24 hours')).toBeInTheDocument()
    expect(screen.getByText(/10\s*mm/)).toBeInTheDocument()
    expect(screen.getByText('24-hour rainfall forecast')).toBeInTheDocument()
    expect(screen.getByText(/Open-Meteo\s*·/)).toBeInTheDocument()
  })

  it('shows -- for missing rainfall values instead of zero', () => {
    const missingWeather = {
      ...LIVE_WEATHER,
      current: { rain: null, precipitation: null, temperature_2m: null, relative_humidity_2m: null },
      rainfall: { last1hMm: null, last24hMm: null, unit: 'mm', observedAt: null, basis: null },
      hourlyForecast: [],
      dailyForecast: [],
    }

    render(
      <FloodIntelligencePanel
        zones={SAMPLE_FLOOD_ZONES}
        selectedZone={null}
        inspectedPoint={INSPECTED_POINT}
        coverage={OUT_OF_COVERAGE}
        demoDataset={{ id: 'mangaluru-demo', label: 'Mangaluru demo dataset' }}
        liveWeather={missingWeather}
        weatherLoading={false}
        weatherError={null}
        onSelectZone={() => {}}
      />
    )

    // Current rain / precipitation and both accumulations fall back to "--".
    const dashes = screen.getAllByText((content) => content.includes('--'))
    expect(dashes.length).toBeGreaterThanOrEqual(4)
  })
})
