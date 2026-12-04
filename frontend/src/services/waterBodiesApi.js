const OVERPASS_ENDPOINTS = [
  'https://ovp.dresel.systems/api-as/interpreter',
]
// Mangaluru (Mangalore), Karnataka bounding box: south, west, north, east
const MANGALURU_BBOX = '12.82,74.77,13.03,74.93'

const CACHE_KEY = 'terrapulse:mangaluru:osm-water-bodies:v1'
const CACHE_TTL_MS = 30 * 60 * 1000 // 30 minutes
const REQUEST_TIMEOUT_MS = 45000

let memoryCache = null

const OVERPASS_QUERY = `
[out:json][timeout:20];
(
  way["waterway"~"^(river|stream|canal)$"](${MANGALURU_BBOX});
  relation["waterway"="river"](${MANGALURU_BBOX});
  way["natural"~"^(water|coastline|bay)$"](${MANGALURU_BBOX});
  relation["natural"="water"](${MANGALURU_BBOX});
);
out geom(${MANGALURU_BBOX});
`.trim()

function toLatLngCoords(geometry) {
  if (!Array.isArray(geometry)) return []
  return geometry
    .filter(
      (pt) =>
        pt &&
        typeof pt.lat === 'number' &&
        typeof pt.lon === 'number' &&
        Number.isFinite(pt.lat) &&
        Number.isFinite(pt.lon)
    )
    .map((pt) => [pt.lat, pt.lon])
}

function pointsMatch(a, b, epsilon = 1e-6) {
  if (!a || !b) return false
  return Math.abs(a[0] - b[0]) < epsilon && Math.abs(a[1] - b[1]) < epsilon
}

function isClosedRing(coords) {
  return coords.length >= 4 && pointsMatch(coords[0], coords[coords.length - 1])
}

function stitchWaySegments(segments) {
  const remaining = segments.map((seg) => [...seg]).filter((seg) => seg.length >= 2)
  const rings = []
  const openLines = []

  while (remaining.length > 0) {
    let current = remaining.shift()
    let extended = true

    while (extended && !isClosedRing(current)) {
      extended = false
      const head = current[0]
      const tail = current[current.length - 1]

      for (let i = 0; i < remaining.length; i += 1) {
        const candidate = remaining[i]
        const candStart = candidate[0]
        const candEnd = candidate[candidate.length - 1]

        if (pointsMatch(tail, candStart)) {
          current = current.concat(candidate.slice(1))
          remaining.splice(i, 1)
          extended = true
          break
        }
        if (pointsMatch(tail, candEnd)) {
          current = current.concat([...candidate].reverse().slice(1))
          remaining.splice(i, 1)
          extended = true
          break
        }
        if (pointsMatch(head, candEnd)) {
          current = candidate.slice(0, -1).concat(current)
          remaining.splice(i, 1)
          extended = true
          break
        }
        if (pointsMatch(head, candStart)) {
          current = [...candidate].reverse().slice(0, -1).concat(current)
          remaining.splice(i, 1)
          extended = true
          break
        }
      }
    }

    if (isClosedRing(current)) {
      rings.push(current)
    } else {
      openLines.push(current)
    }
  }

  return { rings, openLines }
}

function capitalizeWord(value) {
  if (!value || typeof value !== 'string') return ''
  return value.charAt(0).toUpperCase() + value.slice(1).replaceAll('_', ' ')
}

function classifyWaterBody(tags = {}) {
  const natural = tags.natural
  const waterway = tags.waterway
  const water = tags.water

  if (natural === 'coastline') {
    return {
      category: 'coastline',
      typeLabel: 'Coastline',
      osmTag: 'natural=coastline',
    }
  }

  if (natural === 'bay' || water === 'tidal' || water === 'lagoon') {
    return {
      category: 'estuary',
      typeLabel: natural === 'bay' ? 'Estuary / Bay' : 'Tidal Water / Estuary',
      osmTag: natural ? `natural=${natural}` : `water=${water}`,
    }
  }

  if (waterway === 'river' || water === 'river') {
    return {
      category: 'river',
      typeLabel: 'River',
      osmTag: waterway ? `waterway=${waterway}` : `water=${water}`,
    }
  }

  if (waterway === 'canal' || waterway === 'stream') {
    return {
      category: 'stream',
      typeLabel: waterway === 'canal' ? 'Canal' : 'Stream / Tributary',
      osmTag: `waterway=${waterway}`,
    }
  }

  if (natural === 'water' || water) {
    const specific =
      water && ['lake', 'pond', 'reservoir', 'basin'].includes(water)
        ? capitalizeWord(water)
        : 'Lake / Water Body'
    return {
      category: 'lake',
      typeLabel: specific,
      osmTag: water ? `water=${water}` : 'natural=water',
    }
  }

  return {
    category: 'lake',
    typeLabel: 'Water Body',
    osmTag: 'openstreetmap',
  }
}

function resolveName(tags = {}, classification) {
  const rawName = tags['name:en'] || tags.name || tags.alt_name
  if (rawName && rawName.trim()) {
    return rawName.trim()
  }

  if (classification.category === 'coastline') {
    return 'Arabian Sea Coastline (OSM)'
  }

  return `Unnamed ${classification.typeLabel} (OSM)`
}

function normalizeOverpassElements(elements = []) {
  const features = []
  const coveredWayIds = new Set()

  // Process relations first so member ways inherit relation names/types and aren't duplicated
  for (const el of elements) {
    if (el.type !== 'relation' || !Array.isArray(el.members)) continue

    const tags = el.tags || {}
    const classification = classifyWaterBody(tags)
    const name = resolveName(tags, classification)

    if (tags.natural === 'water' || tags.natural === 'bay') {
      const outerSegments = []
      for (const member of el.members) {
        if (member.type !== 'way' || !Array.isArray(member.geometry)) continue
        if (member.role === 'inner') continue
        coveredWayIds.add(member.ref)
        const coords = toLatLngCoords(member.geometry)
        if (coords.length >= 2) outerSegments.push(coords)
      }

      const { rings, openLines } = stitchWaySegments(outerSegments)

      rings.forEach((ring, idx) => {
        features.push({
          id: `rel-${el.id}-ring-${idx}`,
          osmId: `relation/${el.id}`,
          name,
          category: classification.category,
          typeLabel: classification.typeLabel,
          osmTag: classification.osmTag,
          geometryType: 'polygon',
          positions: ring,
        })
      })

      openLines.forEach((line, idx) => {
        features.push({
          id: `rel-${el.id}-line-${idx}`,
          osmId: `relation/${el.id}`,
          name,
          category: classification.category,
          typeLabel: classification.typeLabel,
          osmTag: classification.osmTag,
          geometryType: 'polyline',
          positions: line,
        })
      })
    } else {
      el.members.forEach((member, idx) => {
        if (member.type !== 'way' || !Array.isArray(member.geometry)) return
        coveredWayIds.add(member.ref)
        const coords = toLatLngCoords(member.geometry)
        if (coords.length < 2) return

        const isRiverArea =
          tags.water === 'river' ||
          member.role === 'riverbank' ||
          (isClosedRing(coords) && tags.natural === 'water')

        features.push({
          id: `rel-${el.id}-way-${member.ref}-${idx}`,
          osmId: `relation/${el.id}`,
          name,
          category: classification.category,
          typeLabel: classification.typeLabel,
          osmTag: classification.osmTag,
          geometryType: isRiverArea && isClosedRing(coords) ? 'polygon' : 'polyline',
          positions: coords,
        })
      })
    }
  }

  // Process standalone ways not already represented by a relation
  for (const el of elements) {
    if (el.type !== 'way' || coveredWayIds.has(el.id)) continue

    const coords = toLatLngCoords(el.geometry)
    if (coords.length < 2) continue

    const tags = el.tags || {}
    const classification = classifyWaterBody(tags)
    const name = resolveName(tags, classification)

    const shouldRenderAsPolygon =
      isClosedRing(coords) &&
      tags.natural !== 'coastline' &&
      !['river', 'stream', 'canal'].includes(tags.waterway)

    features.push({
      id: `way-${el.id}`,
      osmId: `way/${el.id}`,
      name,
      category: classification.category,
      typeLabel: classification.typeLabel,
      osmTag: classification.osmTag,
      geometryType: shouldRenderAsPolygon ? 'polygon' : 'polyline',
      positions: coords,
    })
  }

  return features
}

function readCachedFeatures() {
  const now = Date.now()
  if (memoryCache && now - memoryCache.timestamp < CACHE_TTL_MS) {
    return memoryCache.features
  }

  try {
    const raw = window.sessionStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (
      parsed &&
      Array.isArray(parsed.features) &&
      typeof parsed.timestamp === 'number' &&
      now - parsed.timestamp < CACHE_TTL_MS
    ) {
      memoryCache = parsed
      return parsed.features
    }
  } catch {
    // Ignore storage read errors in restricted browser modes
  }

  return null
}

function writeCachedFeatures(features) {
  const record = { timestamp: Date.now(), features }
  memoryCache = record
  try {
    window.sessionStorage.setItem(CACHE_KEY, JSON.stringify(record))
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

async function queryOverpassEndpoint(endpoint, signal) {
  const timeoutController = new AbortController()
  const timerId = window.setTimeout(() => timeoutController.abort(), REQUEST_TIMEOUT_MS)

  const onParentAbort = () => timeoutController.abort()
  signal?.addEventListener('abort', onParentAbort, { once: true })

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
     headers: {
  'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
  Accept: 'application/json',
},
      body: `data=${encodeURIComponent(OVERPASS_QUERY)}`,
      signal: timeoutController.signal,
    })

    if (!response.ok) {
      throw new Error(`Overpass API returned HTTP ${response.status}`)
    }

    const payload = await response.json()
    if (!Array.isArray(payload?.elements)) {
      throw new Error('Unexpected Overpass API response structure')
    }

    return normalizeOverpassElements(payload.elements)
  } finally {
    window.clearTimeout(timerId)
    signal?.removeEventListener('abort', onParentAbort)
  }
}

/**
 * Fetch OpenStreetMap water bodies around Mangaluru via Overpass API.
 * Results are cached in memory and sessionStorage to avoid repeated requests.
 */
export async function fetchMangaluruWaterBodies({ signal, forceRefresh = false } = {}) {
  if (!forceRefresh) {
    const cached = readCachedFeatures()
    if (cached) {
      return {
        success: true,
        features: cached,
        fromCache: true,
      }
    }
  }

  let lastError = null

  for (const endpoint of OVERPASS_ENDPOINTS) {
    if (signal?.aborted) {
      return { success: false, aborted: true }
    }

    try {
      const features = await queryOverpassEndpoint(endpoint, signal)
      writeCachedFeatures(features)
      return {
        success: true,
        features,
        fromCache: false,
      }
    } catch (error) {
      if (signal?.aborted) {
        return { success: false, aborted: true }
      }
      lastError = error
    }
  }

  return {
    success: false,
    error:
      lastError?.name === 'AbortError'
        ? 'OpenStreetMap water bodies request timed out. Please retry.'
        : 'Unable to fetch OpenStreetMap water bodies right now. Other map layers remain active.',
  }
}
