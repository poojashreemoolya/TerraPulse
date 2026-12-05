import { describe, expect, it } from 'vitest'

import {
  assessHeatRisk,
  buildHeatRecommendations,
  getRiskLevelForScore,
} from './heatRiskEngine'
import { describeWeatherCode, formatCompassDirection } from '../../services/weatherApi'

describe('assessHeatRisk', () => {
  it('returns Low risk for cool conditions even with high humidity', () => {
    const result = assessHeatRisk({
      temperature_2m: 16,
      apparent_temperature: 15,
      relative_humidity_2m: 88,
      wind_speed_10m: 2,
    })

    expect(result.status).toBe('ready')
    expect(result.score).toBe(0)
    expect(result.level.id).toBe('low')
    expect(result.confidence).toBe('full')
  })

  it('returns Very High risk for extreme heat, humidity, and calm wind', () => {
    const result = assessHeatRisk({
      temperature_2m: 41,
      apparent_temperature: 45,
      relative_humidity_2m: 78,
      wind_speed_10m: 3,
    })

    expect(result.status).toBe('ready')
    expect(result.score).toBeGreaterThanOrEqual(85)
    expect(result.level.id).toBe('very-high')
    expect(result.confidence).toBe('full')
  })

  it('computes Moderate/High range for warm humid weather', () => {
    const result = assessHeatRisk({
      temperature_2m: 31,
      apparent_temperature: 34,
      relative_humidity_2m: 65,
      wind_speed_10m: 8,
    })

    expect(result.status).toBe('ready')
    expect(result.score).toBeGreaterThanOrEqual(45)
    expect(result.score).toBeLessThanOrEqual(74)
    expect(['moderate', 'high']).toContain(result.level.id)
  })

  it('returns unavailable when required temperature fields are missing', () => {
    const missingTemp = assessHeatRisk({
      temperature_2m: null,
      apparent_temperature: 33,
      relative_humidity_2m: 60,
    })

    expect(missingTemp.status).toBe('unavailable')
    expect(missingTemp.score).toBeNull()
    expect(missingTemp.missingRequiredFields).toEqual(['temperature_2m'])

    const missingPayload = assessHeatRisk(null)
    expect(missingPayload.status).toBe('unavailable')
  })

  it('marks partial confidence and normalizes when humidity or wind is missing', () => {
    const result = assessHeatRisk({
      temperature_2m: 42,
      apparent_temperature: 42,
      relative_humidity_2m: null,
      wind_speed_10m: null,
    })

    expect(result.status).toBe('ready')
    expect(result.confidence).toBe('partial')
    expect(result.missingOptionalFields).toEqual([
      'relative_humidity_2m',
      'wind_speed_10m',
    ])
    expect(result.availableMaxWeight).toBe(70)
    expect(result.score).toBe(100)
  })

  it('handles Fahrenheit and m/s units if returned', () => {
    const result = assessHeatRisk(
      {
        temperature_2m: 104,
        apparent_temperature: 107.6,
        relative_humidity_2m: 60,
        wind_speed_10m: 1,
      },
      {
        temperature_2m: '°F',
        apparent_temperature: '°F',
        relative_humidity_2m: '%',
        wind_speed_10m: 'm/s',
      }
    )

    expect(result.status).toBe('ready')
    expect(result.level.id).toBe('very-high')
  })
})

describe('buildHeatRecommendations', () => {
  it('surfaces humidity, low-wind, and thunderstorm guidance', () => {
    const weather = {
      temperature_2m: 34,
      apparent_temperature: 39,
      relative_humidity_2m: 72,
      wind_speed_10m: 4,
      weather_code: 95,
      precipitation: 2.4,
    }
    const assessment = assessHeatRisk(weather)
    const ids = buildHeatRecommendations(assessment, weather).map((item) => item.id)

    expect(ids).toContain('hydration')
    expect(ids).toContain('humidity-cooling')
    expect(ids).toContain('low-wind')
    expect(ids).toContain('weather-condition')
  })
})

describe('weather helpers', () => {
  it('maps WMO codes, compass directions, and risk thresholds safely', () => {
    expect(describeWeatherCode(0).label).toBe('Clear sky')
    expect(describeWeatherCode(null).label).toBe('Unavailable')
    expect(formatCompassDirection(0)).toBe('N')
    expect(formatCompassDirection(225)).toBe('SW')
    expect(formatCompassDirection(undefined)).toBeNull()
    expect(getRiskLevelForScore(24).id).toBe('low')
    expect(getRiskLevelForScore(25).id).toBe('moderate')
    expect(getRiskLevelForScore(50).id).toBe('high')
    expect(getRiskLevelForScore(75).id).toBe('very-high')
  })
})
