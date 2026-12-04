import { describe, expect, it, vi } from 'vitest'

import { fetchLiveWeather, normaliseWeatherPayload } from './weatherApi'

const PAYLOAD = {
  success: true,
  location: { latitude: 12.9, longitude: 74.85, timezone: 'Asia/Kolkata' },
  current_weather: { temperature_2m: 27.4, rain: 1.4 },
  units: { rain: 'mm', precipitation: 'mm' },
  rainfall: {
    last_1h_mm: 2.0,
    last_24h_mm: 10.0,
    unit: 'mm',
    observed_at: '2026-12-04T14:30',
    basis: 'Open-Meteo hourly precipitation',
  },
  hourly_forecast: [
    { time: '2026-12-04T14:00', precipitation_mm: 2.0, rain_mm: 1.8, precipitation_probability_pct: 13 },
  ],
  daily_forecast: [
    { date: '2026-12-04', precipitation_total_mm: 12.25, precipitation_probability_max_pct: 76 },
  ],
  source: { provider: 'Open-Meteo' },
  updated_at: '2026-12-04T14:35:00Z',
}

describe('normaliseWeatherPayload', () => {
  it('maps every documented field into the UI shape', () => {
    const result = normaliseWeatherPayload(PAYLOAD)

    expect(result.success).toBe(true)
    expect(result.current).toEqual(PAYLOAD.current_weather)
    expect(result.location).toEqual(PAYLOAD.location)
    expect(result.rainfall).toEqual({
      last1hMm: 2.0,
      last24hMm: 10.0,
      unit: 'mm',
      observedAt: '2026-12-04T14:30',
      basis: 'Open-Meteo hourly precipitation',
    })
    expect(result.hourlyForecast).toEqual([
      { time: '2026-12-04T14:00', precipitationMm: 2.0, rainMm: 1.8, probabilityPct: 13 },
    ])
    expect(result.dailyForecast).toEqual([
      { date: '2026-12-04', totalMm: 12.25, probabilityMaxPct: 76 },
    ])
    expect(result.source).toEqual({ provider: 'Open-Meteo' })
    expect(result.updatedAt).toBe('2026-12-04T14:35:00Z')
  })

  it('reports null/empty blocks instead of inventing values', () => {
    const result = normaliseWeatherPayload({ success: true })

    expect(result.current).toBeNull()
    expect(result.rainfall).toBeNull()
    expect(result.hourlyForecast).toEqual([])
    expect(result.dailyForecast).toEqual([])
    expect(result.source).toBeNull()
    expect(result.updatedAt).toBeNull()
  })
})

describe('fetchLiveWeather', () => {
  it('returns the normalised payload on success', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => PAYLOAD,
    })
    vi.stubGlobal('fetch', fetchMock)

    const result = await fetchLiveWeather(12.9, 74.8)

    expect(result.success).toBe(true)
    expect(result.rainfall.last1hMm).toBe(2.0)
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/weather?'),
      expect.objectContaining({ signal: undefined })
    )
  })

  it('reports an HTTP failure without throwing', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 502 }))

    const result = await fetchLiveWeather(12.9, 74.8)

    expect(result.success).toBe(false)
    expect(result.error).toContain('502')
  })

  it('reports an API-level failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: false, error: 'upstream down' }),
      })
    )

    const result = await fetchLiveWeather(12.9, 74.8)

    expect(result.success).toBe(false)
    expect(result.error).toBe('upstream down')
  })

  it('reports a network error gracefully', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')))

    const result = await fetchLiveWeather(12.9, 74.8)

    expect(result.success).toBe(false)
    expect(result.error).toContain('unavailable')
  })

  it('reports an aborted request', async () => {
    const abortError = new Error('aborted')
    abortError.name = 'AbortError'
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(abortError))

    const result = await fetchLiveWeather(12.9, 74.8)

    expect(result.success).toBe(false)
    expect(result.aborted).toBe(true)
  })
})
