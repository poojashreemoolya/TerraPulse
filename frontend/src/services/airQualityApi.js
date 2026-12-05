
import { apiUrl } from './apiBase'

async function requestAirQuality(lat, lon, { signal } = {}) {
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
    response = await fetch(
      apiUrl(`/api/air-quality?${query.toString()}`),
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal,
      }
    )
  } catch (networkError) {
    if (networkError?.name === 'AbortError') {
      throw networkError
    }

    throw new Error(
      'Unable to reach the TerraPulse backend (/api/air-quality). Make sure the Flask server is running on port 5000.',
      { cause: networkError }
    )
  }

  let payload

  try {
    payload = await response.json()
  } catch (parseError) {
    throw new Error(
      `Air quality API returned an unreadable response (HTTP ${response.status}).`,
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

  if (
    !payload.current_air_quality ||
    typeof payload.current_air_quality !== 'object'
  ) {
    throw new Error(
      'Air quality API response did not contain current_air_quality data.'
    )
  }

  return payload
}

export async function fetchAirQualityByCoords(lat, lon, { signal } = {}) {
  return requestAirQuality(lat, lon, { signal })
}