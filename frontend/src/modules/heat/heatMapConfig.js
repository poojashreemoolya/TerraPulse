export const HEAT_PRESET_COORDINATES = [
  { name: 'New Delhi', lat: 28.6139, lon: 77.209 },
  { name: 'Mangaluru', lat: 12.9141, lon: 74.856 },
  { name: 'Mumbai', lat: 19.076, lon: 72.8777 },
  { name: 'Phoenix', lat: 33.4484, lon: -112.074 },
  { name: 'London', lat: 51.5072, lon: -0.1276 },
]

export const HEAT_MAP_RISK_COLORS = {
  low: {
    label: 'Low',
    range: '0–24',
    color: '#10b981',
    fillColor: '#34d399',
    radiusMeters: 900,
  },
  moderate: {
    label: 'Moderate',
    range: '25–49',
    color: '#f59e0b',
    fillColor: '#fbbf24',
    radiusMeters: 1200,
  },
  high: {
    label: 'High',
    range: '50–74',
    color: '#f97316',
    fillColor: '#fb923c',
    radiusMeters: 1500,
  },
  'very-high': {
    label: 'Very High',
    range: '75–100',
    color: '#e11d48',
    fillColor: '#fb7185',
    radiusMeters: 1800,
  },
}
