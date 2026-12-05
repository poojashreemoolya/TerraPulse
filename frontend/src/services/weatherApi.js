
import { apiUrl } from './apiBase'

/**
 * Client for TerraPulse's Flask weather API (`/api/weather` and `/api/health`).
 * Consumes real Open-Meteo data returned by the shared backend without inventing readings.
 *
 * Heat Intelligence uses the throwing helpers (`fetchWeatherByCoords`, `fetchBackendHealth`).
 * Flood Intelligence uses the non-throwing compatibility wrapper (`fetchLiveWeather`).
 */

const WMO_WEATHER_CODES = {
  0: { label: 'Clear sky', category: 'clear' },
  1: { label: 'Mainly clear', category: 'clear' },
  2: { label: 'Partly cloudy', category: 'cloudy' },
  3: { label: 'Overcast', category: 'cloudy' },
  45: { label: 'Fog', category: 'fog' },
  48: { label: 'Depositing rime fog', category: 'fog' },
  51: { label: 'Light drizzle', category: 'rain' },
  53: { label: 'Moderate drizzle', category: 'rain' },
  55: { label: 'Dense drizzle', category: 'rain' },
  56: { label: 'Light freezing drizzle', category: 'rain' },
  57: { label: 'Dense freezing drizzle', category: 'rain' },
  61: { label: 'Slight rain', category: 'rain' },
  63: { label: 'Moderate rain', category: 'rain' },
  65: { label: 'Heavy rain', category: 'rain' },
  66: { label: 'Light freezing rain', category: 'rain' },
  67: { label: 'Heavy freezing rain', category: 'rain' },
  71: { label: 'Slight snowfall', category: 'snow' },
  73: { label: 'Moderate snowfall', category: 'snow' },
  75: { label: 'Heavy snowfall', category: 'snow' },
  77: { label: 'Snow grains', category: 'snow' },
  80: { label: 'Slight rain showers', category: 'rain' },
  81: { label: 'Moderate rain showers', category: 'rain' },
  82: { label: 'Violent rain showers', category: 'rain' },
  85: { label: 'Slight snow showers', category: 'snow' },
  86: { label: 'Heavy snow showers', category: 'snow' },
  95: { label: 'Thunderstorm', category: 'storm' },
  96: { label: 'Thunderstorm with slight hail', category: 'storm' },
  99: { label: 'Thunderstorm with heavy hail', category: 'storm' },
}

export function describeWeatherCode(code) {
  if (typeof code !== 'number' || !Number.isFinite(code)) {
    return { label: 'Unavailable', category: 'unknown', code: null }
  }

  const match = WMO_WEATHER_CODES[code]

  if (match) {
    return { ...match, code }
  }

  return { label: `Weather code ${code}`, category: 'unknown', code }
}

export function formatCompassDirection(degrees) {
  if (typeof degrees !== 'number' || !Number.isFinite(degrees)) {
    return null
  }

  const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
  const normalized = ((degrees % 360) + 360) % 360
  const index = Math.round(normalized / 45) % 8

  return directions[index]
}

export function formatHourlyTime(value, location = null) {
  if (value == null) return '--'
  if (typeof value !== 'string') return String(value)

  const hasOffset = /[zZ]|[+-]\d{2}:?\d{2}$/u.test(value)

  if (hasOffset) {
    try {
      const date = new Date(value)

      if (!Number.isNaN(date.getTime())) {
        const timeZone = location?.timezone || location?.timeZone || null

        if (timeZone) {
          return new Intl.DateTimeFormat('en-GB', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
            timeZone,
          }).format(date)
        }

        const offset = location?.utc_offset_seconds

        if (typeof offset === 'number' && Number.isFinite(offset)) {
          const local = new Date(date.getTime() + offset * 1000)
          const hh = String(local.getUTCHours()).padStart(2, '0')
          const mm = String(local.getUTCMinutes()).padStart(2, '0')

          return `${hh}:${mm}`
        }
      }
    } catch {
      // Fall through to naive extraction.
    }
  }

  const match = value.match(/T(\d{1,2}):(\d{2})/)

  if (match) {
    return `${match[1].padStart(2, '0')}:${match[2]}`
  }

  const match2 = value.match(/[ T](\d{1,2}):(\d{2})/)

  if (match2) {
    return `${match2[1].padStart(2, '0')}:${match2[2]}`
  }

  return value.length > 5 ? value.slice(0, 5) : value
}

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

async function requestWeather(lat, lon, { signal } = {}) {
  const latitude = Number(lat)
  const longitude = Number(lon)

  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    throw new Error('Latitude must be a number between -90 and 90.')
  }

  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw new Error('Longitude must be a number between -180 and 180.')
  }

  const query = new URLSearchParams({
    lat: String(latitude),
    lon: String(longitude),
  })

  let response

  try {
    response = await fetch(apiUrl(`/api/weather?${query.toString()}`), {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    })
  } catch (networkError) {
    if (networkError?.name === 'AbortError') {
      throw networkError
    }

    throw new Error(
      'Weather service is unavailable. Make sure the Flask server is running on port 5000.',
      { cause: networkError }
    )
  }

  let payload

  try {
    payload = await response.json()
  } catch (parseError) {
    throw new Error(
      `Weather API returned an unreadable response (HTTP ${response.status}).`,
      { cause: parseError }
    )
  }

  if (!response.ok || !payload?.success) {
    const serverMessage =
      payload?.error || `Request failed with status ${response.status}.`

    const error = new Error(serverMessage)
    error.status = response.status

    throw error
  }

  if (!payload.current_weather || typeof payload.current_weather !== 'object') {
    throw new Error('Weather API response did not contain current_weather data.')
  }

  return payload
}

export async function fetchWeatherByCoords(lat, lon, { signal } = {}) {
  return requestWeather(lat, lon, { signal })
}

export async function fetchLiveWeather(lat, lon, signal) {
  try {
    const payload = await requestWeather(lat, lon, { signal })
    return normaliseWeatherPayload(payload)
  } catch (error) {
    if (error?.name === 'AbortError') {
      return { success: false, aborted: true }
    }

    return {
      success: false,
      error: error?.message || 'Unable to load live weather data.',
    }
  }
}

export async function fetchBackendHealth({ signal } = {}) {
  const response = await fetch(apiUrl('/api/health'), {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  })

  if (!response.ok) {
    throw new Error(`Health check failed (HTTP ${response.status}).`)
  }

  return response.json()
}