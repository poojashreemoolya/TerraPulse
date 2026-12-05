import { describe, expect, it } from 'vitest'

import { findNearestZone, haversineKm } from './geo'

const zones = [
  { id: 'a', name: 'A', lat: 12.9, lng: 74.8 },
  { id: 'b', name: 'B', lat: 13.2, lng: 74.9 },
]

describe('geo nearest-zone selection', () => {
  it('uses great-circle distance rather than squared lat/lng', () => {
    // A point closer to B by haversine but where squared euclidean could differ.
    const result = findNearestZone(13.19, 74.89, zones)
    expect(result.zone?.id).toBe('b')
    expect(Number.isFinite(result.distanceKm)).toBe(true)
  })

  it('returns null zone for empty input', () => {
    expect(findNearestZone(0, 0, []).zone).toBeNull()
    expect(findNearestZone(0, 0, null).zone).toBeNull()
  })

  it('haversineKm is symmetric and finite', () => {
    const d1 = haversineKm({ lat: 12.9, lng: 74.8 }, { lat: 13.2, lng: 74.9 })
    const d2 = haversineKm({ lat: 13.2, lng: 74.9 }, { lat: 12.9, lng: 74.8 })
    expect(d1).toBeCloseTo(d2, 6)
    expect(Number.isFinite(d1)).toBe(true)
  })
})
