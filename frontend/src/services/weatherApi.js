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
      'Unable to reach the TerraPulse backend (/api/weather). Make sure the Flask server is running on port 5000.',
      { cause: networkError },
    )
  }

  let payload
  try {
    payload = await response.json()
  } catch (parseError) {
    throw new Error(`Weather API returned an unreadable response (HTTP ${response.status}).`, {
      cause: parseError,
    })
  }

  if (!response.ok || !payload?.success) {
    const serverMessage = payload?.error || `Request failed with status ${response.status}.`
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

/**
 * Flood Intelligence compatibility wrapper: same request, but returns a result object
 * instead of throwing, so callers can render an inline error and keep sample data.
 */
export async function fetchLiveWeather(lat, lon, signal) {
  try {
    const payload = await requestWeather(lat, lon, { signal })
    return {
      success: true,
      location: payload.location,
      current: payload.current_weather,
      units: payload.units,
    }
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
