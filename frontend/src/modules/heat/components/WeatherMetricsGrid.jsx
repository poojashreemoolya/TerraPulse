import { Cloud, CloudRain, CloudSun, Droplets, Sun, Thermometer, Wind } from 'lucide-react'
import { describeWeatherCode, formatCompassDirection } from '../../../services/weatherApi'

function formatReading(value, unit = '') {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return { text: 'Unavailable', available: false }
  }
  return {
    text: `${value}${unit ? ` ${unit}` : ''}`,
    available: true,
  }
}

function getConditionIcon(category) {
  switch (category) {
    case 'clear':
      return Sun
    case 'rain':
    case 'storm':
      return CloudRain
    case 'cloudy':
      return Cloud
    default:
      return CloudSun
  }
}

export function WeatherMetricsGrid({ currentWeather, units = {} }) {
  if (!currentWeather) return null

  const temp = formatReading(currentWeather.temperature_2m, units.temperature_2m || '°C')
  const apparent = formatReading(
    currentWeather.apparent_temperature,
    units.apparent_temperature || units.temperature_2m || '°C',
  )
  const humidity = formatReading(
    currentWeather.relative_humidity_2m,
    units.relative_humidity_2m || '%',
  )
  const wind = formatReading(currentWeather.wind_speed_10m, units.wind_speed_10m || 'km/h')
  const compass = formatCompassDirection(currentWeather.wind_direction_10m)
  const condition = describeWeatherCode(currentWeather.weather_code)
  const ConditionIcon = getConditionIcon(condition.category)
  const precipitation = formatReading(currentWeather.precipitation, units.precipitation || 'mm')

  const cards = [
    {
      id: 'temperature',
      label: 'Air Temperature',
      value: temp.text,
      available: temp.available,
      subtitle: 'Measured at 2m height',
      icon: Thermometer,
      accent: 'text-orange-600 bg-orange-50',
    },
    {
      id: 'apparent',
      label: 'Apparent Temp',
      value: apparent.text,
      available: apparent.available,
      subtitle: 'Feels-like thermal load',
      icon: Sun,
      accent: 'text-rose-600 bg-rose-50',
    },
    {
      id: 'humidity',
      label: 'Relative Humidity',
      value: humidity.text,
      available: humidity.available,
      subtitle: 'Affects sweat evaporation',
      icon: Droplets,
      accent: 'text-sky-600 bg-sky-50',
    },
    {
      id: 'wind',
      label: 'Wind Speed',
      value: wind.text,
      available: wind.available,
      subtitle: compass
        ? `From ${compass} (${currentWeather.wind_direction_10m}°)`
        : '10m surface airflow',
      icon: Wind,
      accent: 'text-teal-600 bg-teal-50',
    },
    {
      id: 'conditions',
      label: 'Conditions',
      value: condition.label,
      available: condition.code !== null,
      subtitle: precipitation.available
        ? `Precipitation: ${precipitation.text}`
        : 'Current sky & weather state',
      icon: ConditionIcon,
      accent: 'text-indigo-600 bg-indigo-50',
    },
  ]

  return (
    <section aria-label="Live weather measurements">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-600">
          Live Open-Meteo Measurements
        </h3>
        {currentWeather.time && (
          <span className="text-xs text-slate-500">Observation time: {currentWeather.time}</span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {cards.map((card) => {
          const Icon = card.icon
          return (
            <article
              key={card.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs transition hover:border-slate-300"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">{card.label}</span>
                <span className={`rounded-lg p-1.5 ${card.accent}`}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>

              <p
                className={`mt-2.5 text-xl font-bold tracking-tight ${
                  card.available ? 'text-slate-900' : 'text-slate-400'
                }`}
              >
                {card.value}
              </p>

              <p className="mt-1 text-xs text-slate-500">{card.subtitle}</p>
            </article>
          )
        })}
      </div>
    </section>
  )
}
