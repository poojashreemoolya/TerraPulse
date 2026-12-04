export const DEFAULT_MAP_CENTER = {
  name: 'Mangaluru, Karnataka',
  lat: 12.9141,
  lng: 74.8560,
  zoom: 12,
}

/**
 * Describes the hand-authored Mangaluru dataset below. This is DEMO coverage:
 * static sample values, not a live or monitored feed.
 *
 * The dataset carries no coverage geometry of its own. Whether it applies to a
 * point is decided by the backend (`demo.applicable` in /api/geo/nearest), so the
 * radius and its origin live in exactly one place.
 */
export const DEMO_DATASET = {
  id: 'mangaluru-demo',
  label: 'Mangaluru demo dataset',
}


export const SEVERITY_CONFIG = {
  low: {
    label: 'Low',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500',
    color: '#10b981',
    fillColor: '#34d399',
    radiusMeters: 450,
    summary: 'Normal drainage flow; minimal surface pooling expected.',
  },
  moderate: {
    label: 'Moderate',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-500',
    color: '#f59e0b',
    fillColor: '#fbbf24',
    radiusMeters: 650,
    summary: 'Localized street waterlogging possible during sustained rain.',
  },
  high: {
    label: 'High',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-200',
    dotClass: 'bg-orange-500',
    color: '#f97316',
    fillColor: '#fb923c',
    radiusMeters: 850,
    summary: 'Significant runoff accumulation; low-lying roads may flood.',
  },
  critical: {
    label: 'Critical',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
    dotClass: 'bg-rose-600',
    color: '#e11d48',
    fillColor: '#fb7185',
    radiusMeters: 1000,
    summary: 'Severe flood-risk hotspot; rapid waterlogging and traffic disruption.',
  },
}

export const DEFAULT_MAP_LAYERS = {
  floodMarkers: true,
  riskZones: true,
  waterloggingHotspots: true,
  waterBodies: false,
  rainfall: false,
  userLocation: true,
}

export const WATER_BODY_STYLES = {
  river: {
    label: 'River',
    color: '#0284c7',
    fillColor: '#38bdf8',
    weight: 3.5,
    opacity: 0.88,
    fillOpacity: 0.35,
  },
  coastline: {
    label: 'Coastline / Arabian Sea',
    color: '#0f766e',
    fillColor: '#14b8a6',
    weight: 3,
    opacity: 0.9,
    fillOpacity: 0.25,
  },
  estuary: {
    label: 'Estuary / Bay',
    color: '#0369a1',
    fillColor: '#0ea5e9',
    weight: 2.5,
    opacity: 0.85,
    fillOpacity: 0.38,
  },
  lake: {
    label: 'Lake / Water Body',
    color: '#0284c7',
    fillColor: '#38bdf8',
    weight: 2,
    opacity: 0.85,
    fillOpacity: 0.42,
  },
  stream: {
    label: 'Stream / Canal',
    color: '#38bdf8',
    fillColor: '#7dd3fc',
    weight: 2,
    opacity: 0.8,
    fillOpacity: 0.3,
  },
}

/**
 * Demonstration / sample flood-risk markers around Mangaluru (Mangalore), Karnataka.
 * Replace or hydrate with live backend flood risk endpoints in Stage 2.
 */
export const SAMPLE_FLOOD_ZONES = [
  {
    id: 'mng-kottara',
    name: 'Kottara Chowki (Sample Zone)',
    area: 'NH-66 Low-Lying Junction',
    lat: 12.9050,
    lng: 74.8350,
    severity: 'critical',
    riskScore: 88,
    isWaterloggingHotspot: true,
    isSampleData: true,
    rainfall: {
      last1hMm: 34.5,
      last24hMm: 142.0,
      intensityLabel: 'Very Heavy',
      drainageLoadPct: 94,
    },
    floodDetails: {
      elevationNote: 'Low-lying stormwater convergence basin near NH-66',
      waterloggingRisk: 'High probability of knee-deep road inundation',
      tideInfluence: 'Moderate backwater effect during high tide',
      advisories: [
        'Avoid underpass and service-road stretches during peak downpours.',
        'Monitor stormwater drain clearance alerts before commuting.',
        'Keep emergency contacts and alternate highland routes ready.',
      ],
    },
  },
  {
    id: 'mng-pumpwell',
    name: 'Pumpwell Circle (Sample Zone)',
    area: 'Mahaveer Circle Underpass',
    lat: 12.8685,
    lng: 74.8655,
    severity: 'high',
    riskScore: 76,
    isWaterloggingHotspot: true,
    isSampleData: true,
    rainfall: {
      last1hMm: 26.2,
      last24hMm: 118.5,
      intensityLabel: 'Heavy',
      drainageLoadPct: 84,
    },
    floodDetails: {
      elevationNote: 'Depressed highway junction and major transit choke point',
      waterloggingRisk: 'Rapid pooling along flyover approaches & bus bays',
      tideInfluence: 'Minimal direct tidal influence; runoff-driven',
      advisories: [
        'Expect slow-moving traffic and water pooling in low lanes.',
        'Use elevated lanes where open and avoid stalled vehicles.',
      ],
    },
  },
  {
    id: 'mng-bunder',
    name: 'Bunder & Old Port Basin (Sample Zone)',
    area: 'Netravati–Gurupura Estuary Edge',
    lat: 12.8595,
    lng: 74.8325,
    severity: 'high',
    riskScore: 74,
    isWaterloggingHotspot: true,
    isSampleData: true,
    rainfall: {
      last1hMm: 24.0,
      last24hMm: 112.0,
      intensityLabel: 'Heavy',
      drainageLoadPct: 82,
    },
    floodDetails: {
      elevationNote: 'Coastal wharf and estuarine discharge corridor',
      waterloggingRisk: 'Combined river discharge and high-tide surge pooling',
      tideInfluence: 'High — spring tides slow stormwater outflow',
      advisories: [
        'Secure ground-level goods along dockside and low market lanes.',
        'Check local high-tide timing alongside heavy rain advisories.',
      ],
    },
  },
  {
    id: 'mng-kankanady',
    name: 'Kankanady – Valencia Corridor (Sample Zone)',
    area: 'Central Urban Drainage Channel',
    lat: 12.8742,
    lng: 74.8535,
    severity: 'moderate',
    riskScore: 54,
    isWaterloggingHotspot: true,
    isSampleData: true,
    rainfall: {
      last1hMm: 15.8,
      last24hMm: 78.4,
      intensityLabel: 'Moderate',
      drainageLoadPct: 65,
    },
    floodDetails: {
      elevationNote: 'Dense urban catchment with paved surface runoff',
      waterloggingRisk: 'Curbside waterlogging near blocked storm inlets',
      tideInfluence: 'Low',
      advisories: [
        'Watch for ankle-deep puddles at pedestrian crossings.',
        'Report clogged storm grates via Community Reports once active.',
      ],
    },
  },
  {
    id: 'mng-surathkal',
    name: 'Surathkal Coastal Strip (Sample Zone)',
    area: 'North Mangaluru / NITK Shoreline',
    lat: 13.0108,
    lng: 74.7943,
    severity: 'moderate',
    riskScore: 49,
    isWaterloggingHotspot: false,
    isSampleData: true,
    rainfall: {
      last1hMm: 14.2,
      last24hMm: 71.0,
      intensityLabel: 'Moderate',
      drainageLoadPct: 58,
    },
    floodDetails: {
      elevationNote: 'Sandy coastal plain with seasonal monsoon squalls',
      waterloggingRisk: 'Temporary low-spot pooling after squall bursts',
      tideInfluence: 'Moderate coastal wave run-up',
      advisories: [
        'Stay clear of seawall edges during rough monsoon surf.',
        'Check coastal road visibility during heavy rain bands.',
      ],
    },
  },
  {
    id: 'mng-bejai',
    name: 'Bejai – Lalbagh (Sample Zone)',
    area: 'Central Residential Slope',
    lat: 12.8915,
    lng: 74.8442,
    severity: 'low',
    riskScore: 28,
    isWaterloggingHotspot: false,
    isSampleData: true,
    rainfall: {
      last1hMm: 9.4,
      last24hMm: 46.5,
      intensityLabel: 'Light–Moderate',
      drainageLoadPct: 38,
    },
    floodDetails: {
      elevationNote: 'Gentle gradient aiding natural stormwater runoff',
      waterloggingRisk: 'Low; isolated puddles only in unpaved pockets',
      tideInfluence: 'None',
      advisories: [
        'Normal travel conditions; keep drains free of leaf litter.',
      ],
    },
  },
  {
    id: 'mng-kavoor',
    name: 'Kavoor – Bondel Highland (Sample Zone)',
    area: 'North-East Elevated Ridge',
    lat: 12.9278,
    lng: 74.8595,
    severity: 'low',
    riskScore: 19,
    isWaterloggingHotspot: false,
    isSampleData: true,
    rainfall: {
      last1hMm: 7.5,
      last24hMm: 39.0,
      intensityLabel: 'Light',
      drainageLoadPct: 26,
    },
    floodDetails: {
      elevationNote: 'Higher elevation terrain with rapid surface drainage',
      waterloggingRisk: 'Minimal flood risk under normal monsoon conditions',
      tideInfluence: 'None',
      advisories: [
        'Safe zone with low inundation risk; suitable fallback route.',
      ],
    },
  },
]
