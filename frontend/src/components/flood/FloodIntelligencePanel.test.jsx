import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'

import FloodIntelligencePanel from './FloodIntelligencePanel'
import { DEMO_DATASET, SAMPLE_FLOOD_ZONES } from '../../data/floodSampleData'

const DEMO_ZONE = SAMPLE_FLOOD_ZONES[0] // Kottara Chowki
const OTHER_ZONE = SAMPLE_FLOOD_ZONES[1] // Pumpwell Circle

const INSPECTED_POINT = {
  lat: 13.2,
  lng: 74.856,
  label: 'Selected Map Point',
  source: 'map-click',
}

function coveragePayload(overrides = {}) {
  return {
    status: 'ready',
    level: 'demo',
    inBoundingBox: true,
    nearestLocation: { name: 'Mangaluru', stateCode: 'KA', level: 'demo', distanceKm: 0 },
    nearestDistrict: { name: 'Dakshina Kannada', stateCode: 'KA', distanceKm: 0 },
    demo: { applicable: true, datasetId: DEMO_DATASET.id },
    ...overrides,
  }
}

const OUT_OF_COVERAGE = coveragePayload({
  level: 'none',
  nearestLocation: { name: 'Mangaluru', stateCode: 'KA', level: 'demo', distanceKm: 31.85 },
  demo: { applicable: false, datasetId: null },
})

function renderPanel(props = {}) {
  const onSelectZone = vi.fn()
  const result = render(
    <FloodIntelligencePanel
      zones={SAMPLE_FLOOD_ZONES}
      selectedZone={DEMO_ZONE}
      inspectedPoint={null}
      coverage={coveragePayload()}
      demoDataset={DEMO_DATASET}
      liveWeather={null}
      weatherLoading={false}
      weatherError={null}
      onSelectZone={onSelectZone}
      {...props}
    />
  )
  return { ...result, onSelectZone }
}

function expectSampleMetricsHidden() {
  expect(screen.queryByText('Sample Flood Risk Index')).not.toBeInTheDocument()
  expect(screen.queryByText('1-Hour Rainfall')).not.toBeInTheDocument()
  expect(screen.queryByText('24-Hour Total')).not.toBeInTheDocument()
  expect(screen.queryByText('Flood Readiness Guidance')).not.toBeInTheDocument()
  // No sample risk score can leak either.
  expect(screen.queryByText(/\/\s*100/)).not.toBeInTheDocument()
}

function expectSampleMetricsVisible() {
  expect(screen.getByText('Sample Flood Risk Index')).toBeInTheDocument()
  expect(screen.getByText('1-Hour Rainfall')).toBeInTheDocument()
  expect(screen.getByText('24-Hour Total')).toBeInTheDocument()
  expect(screen.getByText('Flood Readiness Guidance')).toBeInTheDocument()
}

describe('demo coverage gating', () => {
  it('shows sample metrics when demo data applies and the dataset matches', () => {
    renderPanel()

    expectSampleMetricsVisible()
    expect(screen.getByText('88 / 100')).toBeInTheDocument()
    expect(screen.getByText('Mangaluru demo dataset')).toBeInTheDocument()
  })

  it('preserves an inspected coordinate while showing the nearest sample risk index', () => {
    renderPanel({
      selectedZone: DEMO_ZONE,
      inspectedPoint: INSPECTED_POINT,
      coverage: coveragePayload(),
    })

    expect(screen.getByText('Selected Map Point')).toBeInTheDocument()
    expect(screen.getByText('Lat 13.2000, Lon 74.8560')).toBeInTheDocument()
    expectSampleMetricsVisible()
    expect(screen.getByText('88 / 100')).toBeInTheDocument()
  })

  it('hides sample metrics when demo data does not apply', () => {
    renderPanel({
      selectedZone: null,
      inspectedPoint: INSPECTED_POINT,
      coverage: OUT_OF_COVERAGE,
    })

    expectSampleMetricsHidden()
    expect(screen.getByText('No flood data at this point')).toBeInTheDocument()
    expect(screen.getByText('No coverage')).toBeInTheDocument()
  })

  it('keeps zone names and selection controls available outside coverage', () => {
    const { onSelectZone } = renderPanel({
      selectedZone: null,
      inspectedPoint: INSPECTED_POINT,
      coverage: OUT_OF_COVERAGE,
    })

    const zoneButtons = screen.getAllByRole('button', { name: /Sample Zone/ })
    expect(zoneButtons).toHaveLength(SAMPLE_FLOOD_ZONES.length)

    fireEvent.click(screen.getByRole('button', { name: /Pumpwell Circle/ }))
    expect(onSelectZone).toHaveBeenCalledTimes(1)
    expect(onSelectZone).toHaveBeenCalledWith(OTHER_ZONE)
  })

  it('hides sample metrics while coverage is still loading', () => {
    renderPanel({
      coverage: {
        status: 'loading',
        level: null,
        inBoundingBox: null,
        nearestLocation: null,
        nearestDistrict: null,
        demo: { applicable: false, datasetId: null },
      },
    })

    expectSampleMetricsHidden()
    expect(screen.getByText('Checking coverage')).toBeInTheDocument()
  })
})

describe('dataset validation', () => {
  it('never shows Mangaluru metrics when the API names a different dataset', () => {
    renderPanel({
      coverage: coveragePayload({
        demo: { applicable: true, datasetId: 'chennai-demo' },
      }),
    })

    expectSampleMetricsHidden()
    // The badge must not claim a dataset we hold no data for.
    expect(screen.queryByText('Mangaluru demo dataset')).not.toBeInTheDocument()
    expect(screen.getByText('Demo dataset')).toBeInTheDocument()
  })

  it('fails safely for an unknown dataset id', () => {
    renderPanel({
      coverage: coveragePayload({
        demo: { applicable: true, datasetId: 'does-not-exist' },
      }),
    })

    expectSampleMetricsHidden()
    expect(screen.queryByText('Mangaluru demo dataset')).not.toBeInTheDocument()
  })
})
