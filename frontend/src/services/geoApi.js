import { apiUrl } from './apiBase'
/**
 * Client helper for the TerraPulse geography backend (/api/geo/*).
 * Uses the Vite dev proxy configured in vite.config.js.
 */
export async function fetchNearestCoverage(lat, lon, signal) {
  try {
    const params = new URLSearchParams({
      lat: String(lat),
      lon: String(lon),
    })

    const response = await fetch(apiUrl(`/api/geo/nearest?${params.toString()}`), { signal })
    if (!response.ok) {
      return {
        success: false,
        error: `Geography service returned HTTP ${response.status}`,
      }
    }

    const payload = await response.json()
    if (!payload?.success) {
      return {
        success: false,
        error: payload?.error || 'Unable to resolve coverage for this point.',
      }
    }

    return {
      success: true,
      geographic: payload.geographic,
      monitoring: payload.monitoring,
      demo: payload.demo,
    }
  } catch (error) {
    if (error.name === 'AbortError') {
      return { success: false, aborted: true }
    }
    return {
      success: false,
      error: 'Geography service unavailable.',
    }
  }
}
