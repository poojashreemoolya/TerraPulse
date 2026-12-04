/**
 * Explainable heuristic heat-risk indicator for TerraPulse.
 *
 * IMPORTANT: This module provides an informational, rule-based heat exposure score (0-100)
 * derived from real weather measurements. It is NOT clinically, medically, or scientifically
 * validated (e.g., it is not a Wet-Bulb Globe Temperature or official heat-warning index).
 */

export const HEAT_RISK_LEVELS = [
  {
    id: 'low',
    label: 'Low',
    min: 0,
    max: 24,
    summary: 'Minimal thermal stress under current weather conditions.',
  },
  {
    id: 'moderate',
    label: 'Moderate',
    min: 25,
    max: 49,
    summary: 'Noticeable warmth; prolonged outdoor exertion can increase strain.',
  },
  {
    id: 'high',
    label: 'High',
    min: 50,
    max: 74,
    summary: 'Elevated heat load; limit intense midday activity and hydrate regularly.',
  },
  {
    id: 'very-high',
    label: 'Very High',
    min: 75,
    max: 100,
    summary: 'Severe heat-exposure conditions; prioritize cooling, shade, and rest.',
  },
]

export const HEAT_RISK_METHODOLOGY = {
  title: 'Explainable Heuristic Heat-Risk Model (0–100)',
  disclaimer:
    'Informational hackathon heuristic only — NOT medically or scientifically validated. Does not measure solar radiation, urban surface heat islands, indoor conditions, or individual health vulnerability.',
  weights: [
    {
      key: 'apparentTemperature',
      label: 'Apparent Temperature ("Feels Like")',
      maxPoints: 45,
      thresholdText: '0 pts at <= 24°C, scaling linearly to 45 pts at >= 42°C.',
      assumption: 'Serves as the primary proxy for combined temperature, humidity, and wind perception.',
    },
    {
      key: 'ambientTemperature',
      label: 'Air Temperature (2m)',
      maxPoints: 25,
      thresholdText: '0 pts at <= 24°C, scaling linearly to 25 pts at >= 42°C.',
      assumption: 'Captures baseline ambient thermal load independent of apparent-temperature adjustments.',
    },
    {
      key: 'humidity',
      label: 'Relative Humidity (Warmth-Gated)',
      maxPoints: 20,
      thresholdText:
        '0 pts at <= 40% RH up to 20 pts at >= 85% RH, multiplied by a warmth factor (0 at <= 22°C air temp, 1 at >= 30°C).',
      assumption:
        'High humidity slows sweat evaporation during warm conditions, whereas cool-humid weather does not create heat stress.',
    },
    {
      key: 'windStagnation',
      label: 'Low-Wind Stagnation (Warmth-Gated)',
      maxPoints: 10,
      thresholdText:
        '10 pts at <= 3 km/h down to 0 pts at >= 20 km/h, multiplied by a warmth factor (0 at <= 24°C air temp, 1 at >= 30°C).',
      assumption:
        'Still air reduces convective cooling in warm weather; breezes help disperse body heat unless ambient air is extremely hot.',
    },
  ],
  missingDataPolicy:
    'Air temperature and apparent temperature are required. If either is missing, no score is fabricated and an Unavailable state is shown. If humidity or wind speed is missing, the score is normalized across available weights and marked Partial Confidence.',
}

function toFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

function linearScale(value, low, high, maxPoints) {
  if (value <= low) return 0
  if (value >= high) return maxPoints
  return ((value - low) / (high - low)) * maxPoints
}

function roundOneDecimal(value) {
  return Math.round(value * 10) / 10
}

function toCelsius(value, unit) {
  if (value === null) return null
  if (typeof unit === 'string' && unit.toLowerCase().includes('f')) {
    return ((value - 32) * 5) / 9
  }
  return value
}

function toKmh(value, unit) {
  if (value === null) return null
  const normalizedUnit = typeof unit === 'string' ? unit.toLowerCase() : ''
  if (normalizedUnit === 'm/s') return value * 3.6
  if (normalizedUnit === 'mph') return value * 1.60934
  return value
}

export function getRiskLevelForScore(score) {
  if (typeof score !== 'number' || !Number.isFinite(score)) {
    return null
  }
  return (
    HEAT_RISK_LEVELS.find((tier) => score >= tier.min && score <= tier.max) ??
    HEAT_RISK_LEVELS[HEAT_RISK_LEVELS.length - 1]
  )
}

/**
 * Assess heat risk from Open-Meteo `current_weather` and `units` objects.
 */
export function assessHeatRisk(currentWeather, units = {}) {
  if (!currentWeather || typeof currentWeather !== 'object') {
    return {
      status: 'unavailable',
      score: null,
      rawScore: null,
      availableMaxWeight: 0,
      level: null,
      confidence: 'none',
      missingRequiredFields: ['temperature_2m', 'apparent_temperature'],
      missingOptionalFields: ['relative_humidity_2m', 'wind_speed_10m'],
      factors: [],
      primaryDriver: null,
      reason: 'Current weather payload is missing.',
    }
  }

  const rawTemp = toFiniteNumber(currentWeather.temperature_2m)
  const rawApparent = toFiniteNumber(currentWeather.apparent_temperature)
  const rawHumidity = toFiniteNumber(currentWeather.relative_humidity_2m)
  const rawWind = toFiniteNumber(currentWeather.wind_speed_10m)

  const missingRequiredFields = []
  if (rawTemp === null) missingRequiredFields.push('temperature_2m')
  if (rawApparent === null) missingRequiredFields.push('apparent_temperature')

  const missingOptionalFields = []
  if (rawHumidity === null) missingOptionalFields.push('relative_humidity_2m')
  if (rawWind === null) missingOptionalFields.push('wind_speed_10m')

  if (missingRequiredFields.length > 0) {
    return {
      status: 'unavailable',
      score: null,
      rawScore: null,
      availableMaxWeight: 0,
      level: null,
      confidence: 'none',
      missingRequiredFields,
      missingOptionalFields,
      factors: [],
      primaryDriver: null,
      reason: `Cannot calculate heat risk because required readings are unavailable: ${missingRequiredFields.join(', ')}.`,
    }
  }

  const tempC = toCelsius(rawTemp, units.temperature_2m)
  const apparentC = toCelsius(rawApparent, units.apparent_temperature || units.temperature_2m)
  const windKmh = toKmh(rawWind, units.wind_speed_10m)

  const apparentPoints = roundOneDecimal(linearScale(apparentC, 24, 42, 45))
  const ambientPoints = roundOneDecimal(linearScale(tempC, 24, 42, 25))

  const humidityWarmthFactor = linearScale(tempC, 22, 30, 1)
  const humidityPoints =
    rawHumidity !== null
      ? roundOneDecimal(linearScale(rawHumidity, 40, 85, 20) * humidityWarmthFactor)
      : null

  const windWarmthFactor = linearScale(tempC, 24, 30, 1)
  const windStagnationRaw =
    windKmh !== null ? 10 - linearScale(windKmh, 3, 20, 10) : null
  const windPoints =
    windStagnationRaw !== null
      ? roundOneDecimal(windStagnationRaw * windWarmthFactor)
      : null

  const factors = [
    {
      key: 'apparentTemperature',
      label: 'Apparent Temperature',
      measuredValue: rawApparent,
      unit: units.apparent_temperature || '°C',
      points: apparentPoints,
      maxPoints: 45,
      available: true,
      explanation:
        apparentC <= 24
          ? 'At or below 24°C comfort baseline (0 pts).'
          : `${roundOneDecimal(apparentC)}°C apparent temp adds ${apparentPoints} / 45 pts.`,
    },
    {
      key: 'ambientTemperature',
      label: 'Air Temperature',
      measuredValue: rawTemp,
      unit: units.temperature_2m || '°C',
      points: ambientPoints,
      maxPoints: 25,
      available: true,
      explanation:
        tempC <= 24
          ? 'At or below 24°C air-temperature baseline (0 pts).'
          : `${roundOneDecimal(tempC)}°C air temp adds ${ambientPoints} / 25 pts.`,
    },
    {
      key: 'humidity',
      label: 'Relative Humidity Impact',
      measuredValue: rawHumidity,
      unit: units.relative_humidity_2m || '%',
      points: humidityPoints,
      maxPoints: 20,
      available: humidityPoints !== null,
      explanation:
        humidityPoints === null
          ? 'Humidity reading unavailable; excluded from score normalization.'
          : tempC <= 22
            ? `${rawHumidity}% RH gated to 0 pts because air temperature is <= 22°C.`
            : `${rawHumidity}% RH with warmth factor ${roundOneDecimal(humidityWarmthFactor)} adds ${humidityPoints} / 20 pts.`,
    },
    {
      key: 'windStagnation',
      label: 'Wind Stagnation Penalty',
      measuredValue: rawWind,
      unit: units.wind_speed_10m || 'km/h',
      points: windPoints,
      maxPoints: 10,
      available: windPoints !== null,
      explanation:
        windPoints === null
          ? 'Wind speed reading unavailable; excluded from score normalization.'
          : tempC <= 24
            ? `${rawWind} ${units.wind_speed_10m || 'km/h'} gated to 0 pts because air temperature is <= 24°C.`
            : `${roundOneDecimal(windKmh)} km/h wind with warmth factor ${roundOneDecimal(windWarmthFactor)} adds ${windPoints} / 10 pts.`,
    },
  ]

  const availableFactors = factors.filter((factor) => factor.available)
  const rawScore = roundOneDecimal(
    availableFactors.reduce((sum, factor) => sum + factor.points, 0),
  )
  const availableMaxWeight = availableFactors.reduce((sum, factor) => sum + factor.maxPoints, 0)
  const normalizedScore = clamp(Math.round((rawScore / availableMaxWeight) * 100), 0, 100)
  const level = getRiskLevelForScore(normalizedScore)

  const sortedByRatio = [...availableFactors]
    .filter((factor) => factor.points > 0)
    .sort((a, b) => b.points / b.maxPoints - a.points / a.maxPoints)

  const primaryDriver =
    sortedByRatio.length > 0
      ? sortedByRatio[0].label
      : 'Cool or mild baseline thermal conditions'

  return {
    status: 'ready',
    score: normalizedScore,
    rawScore,
    availableMaxWeight,
    level,
    confidence: missingOptionalFields.length === 0 ? 'full' : 'partial',
    missingRequiredFields: [],
    missingOptionalFields,
    factors,
    primaryDriver,
    normalizedMetrics: {
      tempC,
      apparentC,
      humidity: rawHumidity,
      windKmh,
    },
  }
}

/**
 * Generate practical preventive heat-safety recommendations tailored to current readings.
 */
export function buildHeatRecommendations(assessment, currentWeather = {}) {
  if (!assessment || assessment.status !== 'ready') {
    return [
      {
        id: 'data-unavailable',
        priority: 'info',
        title: 'Check local advisories while sensor data is incomplete',
        detail:
          'Required temperature readings are missing for this request. Retry shortly or rely on local meteorological guidance before prolonged outdoor exposure.',
        trigger: 'Incomplete weather data',
      },
    ]
  }

  const recommendations = []
  const { score, level, normalizedMetrics } = assessment
  const { tempC, apparentC, humidity, windKmh } = normalizedMetrics
  const weatherCode = toFiniteNumber(currentWeather.weather_code)
  const precipitation = toFiniteNumber(currentWeather.precipitation)

  if (level.id === 'very-high') {
    recommendations.push({
      id: 'limit-exposure',
      priority: 'urgent',
      title: 'Avoid strenuous outdoor activity during peak heat',
      detail:
        'Reschedule heavy labor, sports, or long walks to cooler hours and stay in shaded or air-conditioned indoor spaces.',
      trigger: `Very High risk score (${score}/100)`,
    })
    recommendations.push({
      id: 'check-vulnerable',
      priority: 'urgent',
      title: 'Check on older adults, children, and outdoor workers',
      detail:
        'People with chronic illnesses, limited cooling access, or outdoor shifts face higher heat-illness risk during severe thermal loads.',
      trigger: `Apparent temp ${roundOneDecimal(apparentC)}°C`,
    })
  } else if (level.id === 'high') {
    recommendations.push({
      id: 'pace-activity',
      priority: 'high',
      title: 'Take frequent shade and cooling breaks',
      detail:
        'Break up outdoor tasks into shorter intervals, wear light-colored loose clothing, and pause immediately if feeling dizzy or fatigued.',
      trigger: `High risk score (${score}/100)`,
    })
  } else if (level.id === 'moderate') {
    recommendations.push({
      id: 'moderate-pacing',
      priority: 'moderate',
      title: 'Pace outdoor exertion and use sun protection',
      detail:
        'Warm conditions can accumulate heat strain over long periods outdoors—use shade, breathable fabrics, and UV protection.',
      trigger: `Moderate risk score (${score}/100)`,
    })
  } else {
    recommendations.push({
      id: 'low-baseline',
      priority: 'low',
      title: 'Standard hydration and sun awareness',
      detail:
        'Current heat stress is low; keep water handy if exercising outdoors or working in direct sunlight.',
      trigger: `Low risk score (${score}/100)`,
    })
  }

  if (apparentC >= 28 || tempC >= 28) {
    recommendations.push({
      id: 'hydration',
      priority: apparentC >= 35 ? 'urgent' : 'high',
      title: 'Hydrate proactively before feeling thirsty',
      detail:
        'Sip cool water regularly and replenish electrolytes during sustained sweating; avoid excessive caffeine or alcohol in hot weather.',
      trigger: `Apparent temp ${roundOneDecimal(apparentC)}°C`,
    })
  }

  if (humidity !== null && humidity >= 65 && tempC >= 25) {
    recommendations.push({
      id: 'humidity-cooling',
      priority: 'high',
      title: 'Account for reduced sweat evaporation in high humidity',
      detail:
        `At ${humidity}% humidity, sweat cools the body more slowly. Cool down with wet cloths, cool showers, or air-conditioned spaces rather than relying on shade alone.`,
      trigger: `${humidity}% relative humidity at ${roundOneDecimal(tempC)}°C`,
    })
  }

  if (windKmh !== null && windKmh < 6 && tempC >= 26) {
    recommendations.push({
      id: 'low-wind',
      priority: 'moderate',
      title: 'Seek ventilated or cooled indoor spaces',
      detail:
        `Light wind (${roundOneDecimal(windKmh)} km/h) limits natural airflow cooling outdoors. Use cross-ventilation or mechanical cooling where safe.`,
      trigger: `Low wind (${roundOneDecimal(windKmh)} km/h)`,
    })
  }

  if ((weatherCode !== null && weatherCode >= 95) || (precipitation !== null && precipitation > 0)) {
    const isStorm = weatherCode !== null && weatherCode >= 95
    recommendations.push({
      id: 'weather-condition',
      priority: isStorm ? 'urgent' : 'info',
      title: isStorm
        ? 'Combine heat precautions with thunderstorm shelter safety'
        : 'Plan for wet conditions alongside thermal comfort',
      detail: isStorm
        ? 'Thunderstorm conditions detected—move indoors away from open areas while maintaining hydration and ventilation.'
        : 'Active rainfall is present; damp clothing and elevated humidity can make conditions feel muggy once rain pauses.',
      trigger: isStorm ? 'Thunderstorm weather code' : 'Active precipitation reported',
    })
  }

  return recommendations
}
