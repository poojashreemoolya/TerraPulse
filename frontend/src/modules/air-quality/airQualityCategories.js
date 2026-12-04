export const AQI_STANDARDS = {
  us: {
    key: 'us',
    label: 'US AQI',
    fullName: 'United States Air Quality Index',
    max: 500,
    categories: [
      { id: 'good', label: 'Good', min: 0, max: 50, color: '#10b981', guidance: 'Air quality is satisfactory and poses little or no risk.' },
      { id: 'moderate', label: 'Moderate', min: 51, max: 100, color: '#f59e0b', guidance: 'Acceptable; unusually sensitive people should consider limiting prolonged outdoor exertion.' },
      { id: 'sensitive', label: 'Unhealthy for Sensitive Groups', min: 101, max: 150, color: '#f97316', guidance: 'Sensitive groups may experience health effects; the general public is less likely to be affected.' },
      { id: 'unhealthy', label: 'Unhealthy', min: 151, max: 200, color: '#ef4444', guidance: 'Everyone may begin to experience health effects; sensitive groups may experience more serious effects.' },
      { id: 'very-unhealthy', label: 'Very Unhealthy', min: 201, max: 300, color: '#a855f7', guidance: 'Health alert: everyone may experience more serious health effects.' },
      { id: 'hazardous', label: 'Hazardous', min: 301, max: 500, color: '#7f1d1d', guidance: 'Health warnings of emergency conditions; the entire population is likely to be affected.' },
    ],
  },
  european: {
    key: 'european',
    label: 'European AQI',
    fullName: 'European Air Quality Index',
    max: 100,
    categories: [
      { id: 'good', label: 'Good', min: 0, max: 20, color: '#10b981', guidance: 'Air quality is good. Enjoy your normal outdoor activities.' },
      { id: 'fair', label: 'Fair', min: 21, max: 40, color: '#84cc16', guidance: 'Air quality is acceptable. Sensitive people should consider reducing intense outdoor activity.' },
      { id: 'moderate', label: 'Moderate', min: 41, max: 60, color: '#f59e0b', guidance: 'Moderate air quality. Sensitive groups should reduce prolonged outdoor exertion.' },
      { id: 'poor', label: 'Poor', min: 61, max: 80, color: '#f97316', guidance: 'Poor air quality. Everyone should reduce prolonged outdoor exertion, especially sensitive groups.' },
      { id: 'very-poor', label: 'Very Poor', min: 81, max: 100, color: '#ef4444', guidance: 'Very poor air quality. Avoid prolonged outdoor exertion.' },
      { id: 'extremely-poor', label: 'Extremely Poor', min: 101, max: Infinity, color: '#7f1d1d', guidance: 'Extremely poor air quality. Stay indoors and follow local health advice.' },
    ],
  },
}

export function getAqiCategory(standard, value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null
  }
  const def = AQI_STANDARDS[standard] || AQI_STANDARDS.us
  const clamped = Math.max(0, value)
  for (const cat of def.categories) {
    if (clamped >= cat.min && clamped <= cat.max) {
      return { ...cat, standard: def.key, standardLabel: def.label }
    }
  }
  // Fallback to last category for out-of-range high values.
  const last = def.categories[def.categories.length - 1]
  return { ...last, standard: def.key, standardLabel: def.label }
}

export function getAqiProgress(standard, value) {
  const def = AQI_STANDARDS[standard] || AQI_STANDARDS.us
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0
  return Math.min(1, Math.max(0, value / def.max))
}
