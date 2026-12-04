export const MODULES = {
  heat: {
    eyebrow: 'Heat module',
    title: 'Heat Intelligence',
    description:
      'Hyperlocal heat-risk assessment built on live weather observations and climate context for any coordinate.',
    endpoints: [
      { path: 'GET /api/weather', status: 'implemented' },
      { path: 'GET /api/climate/context', status: 'implemented' },
    ],
  },
  flood: {
    eyebrow: 'Flood module',
    title: 'Flood Intelligence',
    description:
      'Flood readiness and waterlogging risk for neighbourhoods, scored on the shared 0–100 risk scale.',
    endpoints: [
      { path: 'GET /api/weather', status: 'implemented' },
      { path: 'OpenStreetMap Overpass (water bodies)', status: 'external' },
    ],
  },
  dashboard: {
    eyebrow: 'Overview',
    title: 'Climate risk dashboard',
    description:
      'A unified view of heat, flood and community signals across TerraPulse modules.',
    endpoints: [
      { path: 'GET /api/health', status: 'implemented' },
      { path: 'GET /api/dashboard', status: 'implemented' },
    ],
  },
  reports: {
    eyebrow: 'Community module',
    title: 'Community Reports',
    description:
      'Residents report heat, waterlogging and flood conditions that move through review to verification.',
    endpoints: [
      { path: 'GET /api/reports', status: 'implemented' },
      { path: 'POST /api/reports', status: 'implemented' },
    ],
  },
}

export const RISK_LEVELS = [
  { id: 'low', label: 'Low', range: '0–24', tone: 'success' },
  { id: 'moderate', label: 'Moderate', range: '25–49', tone: 'primary' },
  { id: 'high', label: 'High', range: '50–74', tone: 'warning' },
  { id: 'critical', label: 'Critical', range: '75–100', tone: 'warning' },
]
