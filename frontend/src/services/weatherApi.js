/**
 * Client helper for the TerraPulse backend weather endpoint (/api/weather).
 * Uses the Vite dev proxy configured in vite.config.js.
 *
 * The backend payload is normalised into a shape the UI can use directly:
 * current conditions, live 1 h / 24 h rainfall accumulation, hourly and daily
 * forecasts, the data source and the last-updated timestamp. Missing blocks are
 * reported as null/empty rather than invented.
 */
export function normaliseWeatherPayload(payload) {
  const rainfall = payload?.rainfall
    ? {
        last1hMm: payload.rainfall.last_1h_mm ?? null,
        last24hMm: payload.rainfall.last_24h_mm ?? null,
        unit: payload.rainfall.unit || payload?.units?.rain || 'mm',
        observedAt: payload.rainfall.observed_at || null,
        basis: payload.rainfall.basis || null,
      }
    : null

  const hourlyForecast = Array.isArray(payload?.hourly_forecast)
    ? payload.hourly_forecast.map((entry) => ({
        time: entry?.time || null,
        precipitationMm: entry?.precipitation_mm ?? null,
        rainMm: entry?.rain_mm ?? null,
        probabilityPct: entry?.precipitation_probability_pct ?? null,
      }))
    : []

  const dailyForecast = Array.isArray(payload?.daily_forecast)
    ? payload.daily_forecast.map((entry) => ({
        date: entry?.date || null,
        totalMm: entry?.precipitation_total_mm ?? null,
        probabilityMaxPct: entry?.precipitation_probability_max_pct ?? null,
      }))
    : []

  return {
    success: true,
    location: payload?.location || null,
    current: payload?.current_weather || null,
    units: payload?.units || null,
    rainfall,
    hourlyForecast,
    dailyForecast,
    source: payload?.source || null,
    updatedAt: payload?.updated_at || null,
  }
}

export async function fetchLiveWeather(lat, lon, signal) {
  try {
    const params = new URLSearchParams({
      lat: String(lat),
      lon: String(lon),
    })

    const response = await fetch(`/api/weather?${params.toString()}`, { signal })
    if (!response.ok) {
      return {
        success: false,
        error: `Weather service returned HTTP ${response.status}`,
      }
    }

    const payload = await response.json()
    if (!payload?.success) {
      return {
        success: false,
        error: payload?.error || 'Unable to load live weather data.',
      }
    }

    return normaliseWeatherPayload(payload)
  } catch (error) {
    if (error.name === 'AbortError') {
      return { success: false, aborted: true }
    }
    return {
      success: false,
      error: 'Live weather API unavailable (showing sample flood data).',
    }
  }
}
