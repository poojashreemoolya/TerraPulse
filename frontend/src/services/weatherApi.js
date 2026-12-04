/**
 * Client helper for the existing TerraPulse backend weather endpoint (/api/weather).
 * Uses the Vite dev proxy configured in vite.config.js.
 */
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

    return {
      success: true,
      location: payload.location,
      current: payload.current_weather,
      units: payload.units,
    }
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
