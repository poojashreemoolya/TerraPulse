import test from 'node:test'
import assert from 'node:assert/strict'
import {
  assessHeatRisk,
  buildHeatRecommendations,
  getRiskLevelForScore,
} from './heatRiskEngine.js'
import { describeWeatherCode, formatCompassDirection } from '../../services/weatherApi.js'

test('assessHeatRisk returns Low risk for cool conditions even with high humidity', () => {
  const result = assessHeatRisk({
    temperature_2m: 16,
    apparent_temperature: 15,
    relative_humidity_2m: 88,
    wind_speed_10m: 2,
  })

  assert.equal(result.status, 'ready')
  assert.equal(result.score, 0)
  assert.equal(result.level.id, 'low')
  assert.equal(result.confidence, 'full')
})

test('assessHeatRisk returns Very High risk for extreme heat, humidity, and calm wind', () => {
  const result = assessHeatRisk({
    temperature_2m: 41,
    apparent_temperature: 45,
    relative_humidity_2m: 78,
    wind_speed_10m: 3,
  })

  assert.equal(result.status, 'ready')
  assert.ok(result.score >= 85, `Expected Very High score >= 85, got ${result.score}`)
  assert.equal(result.level.id, 'very-high')
  assert.equal(result.confidence, 'full')
})

test('assessHeatRisk computes Moderate/High range accurately for warm humid weather', () => {
  const result = assessHeatRisk({
    temperature_2m: 31,
    apparent_temperature: 34,
    relative_humidity_2m: 65,
    wind_speed_10m: 8,
  })

  assert.equal(result.status, 'ready')
  assert.ok(result.score >= 45 && result.score <= 74, `Unexpected score ${result.score}`)
  assert.ok(['moderate', 'high'].includes(result.level.id))
})

test('assessHeatRisk returns unavailable when required temperature fields are missing', () => {
  const missingTemp = assessHeatRisk({
    temperature_2m: null,
    apparent_temperature: 33,
    relative_humidity_2m: 60,
  })

  assert.equal(missingTemp.status, 'unavailable')
  assert.equal(missingTemp.score, null)
  assert.deepEqual(missingTemp.missingRequiredFields, ['temperature_2m'])

  const missingPayload = assessHeatRisk(null)
  assert.equal(missingPayload.status, 'unavailable')
})

test('assessHeatRisk marks partial confidence and normalizes when humidity or wind is missing', () => {
  const result = assessHeatRisk({
    temperature_2m: 42,
    apparent_temperature: 42,
    relative_humidity_2m: null,
    wind_speed_10m: null,
  })

  assert.equal(result.status, 'ready')
  assert.equal(result.confidence, 'partial')
  assert.deepEqual(result.missingOptionalFields, ['relative_humidity_2m', 'wind_speed_10m'])
  assert.equal(result.availableMaxWeight, 70)
  assert.equal(result.score, 100)
})

test('assessHeatRisk handles Fahrenheit and m/s units if returned', () => {
  const result = assessHeatRisk(
    {
      temperature_2m: 104, // 40°C
      apparent_temperature: 107.6, // 42°C
      relative_humidity_2m: 60,
      wind_speed_10m: 1, // 3.6 km/h
    },
    {
      temperature_2m: '°F',
      apparent_temperature: '°F',
      relative_humidity_2m: '%',
      wind_speed_10m: 'm/s',
    },
  )

  assert.equal(result.status, 'ready')
  assert.equal(result.level.id, 'very-high')
})

test('buildHeatRecommendations surfaces humidity, low-wind, and thunderstorm guidance', () => {
  const weather = {
    temperature_2m: 34,
    apparent_temperature: 39,
    relative_humidity_2m: 72,
    wind_speed_10m: 4,
    weather_code: 95,
    precipitation: 2.4,
  }
  const assessment = assessHeatRisk(weather)
  const recs = buildHeatRecommendations(assessment, weather)
  const ids = recs.map((item) => item.id)

  assert.ok(ids.includes('hydration'))
  assert.ok(ids.includes('humidity-cooling'))
  assert.ok(ids.includes('low-wind'))
  assert.ok(ids.includes('weather-condition'))
})

test('weatherApi helpers map WMO codes and compass directions safely', () => {
  assert.equal(describeWeatherCode(0).label, 'Clear sky')
  assert.equal(describeWeatherCode(null).label, 'Unavailable')
  assert.equal(formatCompassDirection(0), 'N')
  assert.equal(formatCompassDirection(225), 'SW')
  assert.equal(formatCompassDirection(undefined), null)
  assert.equal(getRiskLevelForScore(24).id, 'low')
  assert.equal(getRiskLevelForScore(25).id, 'moderate')
  assert.equal(getRiskLevelForScore(50).id, 'high')
  assert.equal(getRiskLevelForScore(75).id, 'very-high')
})
