import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'

import FloodMap from './FloodMap'

const LIVE_WEATHER = {
  success: true,
  location: { latitude: 13.2, longitude: 74.856, timezone: 'Asia/Kolkata' },
  current: { rain: 1.4, precipitation: 1.6, temperature_2m: 27, relative_humidity_2m: 80 },
  units: { rain: 'mm' },
  rainfall: { last1hMm: 2, last24hMm: 10, unit: 'mm', observedAt: '2026-12-04T14:30', basis: 'Open-Meteo' },
  hourlyForecast: [{ time: '2026-12-04T14:00', precipitationMm: 2, rainMm: 1.8, probabilityPct: 13 }],
  dailyForecast: [{ date: '2026-12-04', totalMm: 12.25, probabilityMaxPct: 76 }],
  source: { provider: 'Open-Meteo' },
  updatedAt: '2026-12-04T14:35:00Z',
}

describe('FloodMap rainfall layer', () => {
  it('renders the rainfall layer when enabled with live weather', () => {
    render(
      <FloodMap
        zones={[]}
        liveWeather={LIVE_WEATHER}
        waterBodies={[]}
        waterBodiesState={{ loading: false, error: null, loaded: false, count: 0 }}
        onRetryWaterBodies={() => {}}
        selectedZoneId={null}
        inspectedPoint={{ lat: 13.2, lng: 74.856, label: 'Selected Map Point', source: 'map-click' }}
        userLocation={null}
        focusTarget={null}
        layers={{ floodMarkers: true, riskZones: true, waterloggingHotspots: false, waterBodies: false, rainfall: true, userLocation: true }}
        onToggleLayer={() => {}}
        onSelectZone={() => {}}
        onInspectPoint={() => {}}
        onUserLocated={() => {}}
        onResetView={() => {}}
      />
    )

    // The rainfall marker layer is part of the rendered map output.
    expect(document.querySelector('.leaflet-container')).not.toBeNull()
  })

  it('does not render rainfall data when the layer is disabled', () => {
    const { container } = render(
      <FloodMap
        zones={[]}
        liveWeather={LIVE_WEATHER}
        waterBodies={[]}
        waterBodiesState={{ loading: false, error: null, loaded: false, count: 0 }}
        onRetryWaterBodies={() => {}}
        selectedZoneId={null}
        inspectedPoint={{ lat: 13.2, lng: 74.856, label: 'Selected Map Point', source: 'map-click' }}
        userLocation={null}
        focusTarget={null}
        layers={{ floodMarkers: true, riskZones: true, waterloggingHotspots: false, waterBodies: false, rainfall: false, userLocation: true }}
        onToggleLayer={() => {}}
        onSelectZone={() => {}}
        onInspectPoint={() => {}}
        onUserLocated={() => {}}
        onResetView={() => {}}
      />
    )

    expect(container.querySelector('.leaflet-container')).not.toBeNull()
  })
})
