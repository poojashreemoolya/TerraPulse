const EARTH_RADIUS_KM = 6371.0088

function toRadians(degrees) {
  return (degrees * Math.PI) / 180
}

/**
 * Great-circle distance between two { lat, lng } points, in kilometres.
 * Returns Infinity for missing or non-finite inputs so callers never treat a
 * bad coordinate as "very close".
 */
export function haversineKm(a, b) {
  if (!a || !b) return Number.POSITIVE_INFINITY

  const lat1 = Number(a.lat)
  const lon1 = Number(a.lng ?? a.lon)
  const lat2 = Number(b.lat)
  const lon2 = Number(b.lng ?? b.lon)

  if (![lat1, lon1, lat2, lon2].every(Number.isFinite)) {
    return Number.POSITIVE_INFINITY
  }

  const phi1 = toRadians(lat1)
  const phi2 = toRadians(lat2)
  const deltaPhi = phi2 - phi1
  const deltaLambda = toRadians(lon2 - lon1)

  const h =
    Math.sin(deltaPhi / 2) ** 2 +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) ** 2

  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)))
}

/**
 * Rank zones by distance from a point.
 *
 * This deliberately makes no coverage decision. Whether a point is inside demo
 * coverage is decided by the backend (`/api/geo/nearest` -> demo.applicable);
 * keeping that logic in one place prevents the two radii from disagreeing.
 */
export function findNearestZone(lat, lng, zones) {
  if (!Array.isArray(zones) || zones.length === 0) {
    return { zone: null, distanceKm: null }
  }

  const origin = { lat, lng }
  let nearest = zones[0]
  let nearestKm = haversineKm(origin, zones[0])

  for (let index = 1; index < zones.length; index += 1) {
    const distance = haversineKm(origin, zones[index])
    if (distance < nearestKm) {
      nearestKm = distance
      nearest = zones[index]
    }
  }

  return {
    zone: nearest,
    distanceKm: Number.isFinite(nearestKm) ? Math.round(nearestKm * 100) / 100 : null,
  }
}
