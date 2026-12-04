import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MapContainer } from 'react-leaflet'

import MapControls from './MapControls'

function renderControls(layers, onToggleLayer = vi.fn()) {
  return render(
    <MapContainer center={[12.9, 74.85]} zoom={10} style={{ height: 200, width: 200 }}>
      <MapControls
        layers={layers}
        onToggleLayer={onToggleLayer}
        onUserLocated={vi.fn()}
        onResetView={vi.fn()}
        waterBodiesState={{ loading: false, error: null, loaded: false, count: 0 }}
        onRetryWaterBodies={vi.fn()}
      />
    </MapContainer>
  )
}

describe('MapControls rainfall layer', () => {
  it('toggles only the rainfall layer', () => {
    const onToggleLayer = vi.fn()
    const layers = {
      floodMarkers: true,
      riskZones: true,
      waterloggingHotspots: false,
      waterBodies: false,
      rainfall: false,
      userLocation: true,
    }

    renderControls(layers, onToggleLayer)

    // Open the layers popover.
    fireEvent.click(screen.getByRole('button', { name: /Layers/i }))
    const rainfallCheckbox = screen.getByLabelText(/Rainfall Forecast/i)
    fireEvent.click(rainfallCheckbox)

    expect(onToggleLayer).toHaveBeenCalledTimes(1)
    expect(onToggleLayer).toHaveBeenCalledWith('rainfall')

    // Other layers remain untouched by this toggle.
    expect(onToggleLayer).not.toHaveBeenCalledWith('floodMarkers')
    expect(onToggleLayer).not.toHaveBeenCalledWith('riskZones')
  })

  it('reflects the rainfall toggle state independently', () => {
    const layersOn = {
      floodMarkers: true,
      riskZones: true,
      waterloggingHotspots: false,
      waterBodies: false,
      rainfall: true,
      userLocation: true,
    }
    renderControls(layersOn)
    fireEvent.click(screen.getByRole('button', { name: /Layers/i }))

    const rainfallCheckbox = screen.getByLabelText(/Rainfall Forecast/i)
    expect(rainfallCheckbox).toBeChecked()

    const floodCheckbox = screen.getByLabelText(/Flood-Risk Markers/i)
    expect(floodCheckbox).toBeChecked()
  })
})
