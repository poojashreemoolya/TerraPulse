"""Open-Meteo weather and rainfall integration.

One service owns every Open-Meteo call; the Flask route in ``routes/weather.py``
only validates input and maps the result to a status code.

The response keeps the keys the existing frontend already reads
(``current_weather``, ``units``, ``location``) and adds rainfall-specific keys:
``rainfall``, ``hourly_forecast``, ``daily_forecast``, ``source`` and
``updated_at``. Times come back in the location's timezone (Open-Meteo
``timezone=auto``), while ``updated_at`` is the fetch time in UTC.
"""

import copy
import time
from datetime import datetime, timezone
from threading import Lock

import requests

OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"
SOURCE = {"provider": "Open-Meteo", "url": OPEN_METEO_URL}

CURRENT_FIELDS = [
    "temperature_2m",
    "relative_humidity_2m",
    "apparent_temperature",
    "precipitation",
    "rain",
    "weather_code",
    "wind_speed_10m",
    "wind_direction_10m",
]

HOURLY_FIELDS = [
    "precipitation",
    "rain",
    "precipitation_probability",
]

DAILY_FIELDS = [
    "precipitation_sum",
    "precipitation_probability_max",
]

# Enough past hours to build a full 24-hour accumulation, plus a forecast window.
PAST_DAYS = 2
FORECAST_DAYS = 5
HOURLY_FORECAST_HOURS = 48

REQUEST_TIMEOUT_SECONDS = 15

# Open-Meteo updates roughly every 15 minutes; five minutes is short enough to
# stay current and long enough to absorb repeated clicks on the same point.
CACHE_TTL_SECONDS = 300
CACHE_MAX_ENTRIES = 64

_cache = {}
_cache_lock = Lock()


# ---------------------------------------------------------------------------
# Cache
# ---------------------------------------------------------------------------


def _cache_get(key):
    now = time.monotonic()
    with _cache_lock:
        entry = _cache.get(key)
        if entry is None:
            return None
        stored_at, payload = entry
        if now - stored_at >= CACHE_TTL_SECONDS:
            _cache.pop(key, None)
            return None
        return copy.deepcopy(payload)


def _cache_put(key, payload):
    now = time.monotonic()
    with _cache_lock:
        if len(_cache) >= CACHE_MAX_ENTRIES and key not in _cache:
            oldest_key = min(_cache, key=lambda item: _cache[item][0])
            _cache.pop(oldest_key, None)
        _cache[key] = (now, copy.deepcopy(payload))


def clear_cache():
    """Drop every cached response. Used by tests and by callers that need fresh data."""
    with _cache_lock:
        _cache.clear()


# ---------------------------------------------------------------------------
# Normalisation helpers
# ---------------------------------------------------------------------------


def _is_number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def _round(value, digits=2):
    return round(float(value), digits) if _is_number(value) else None


def _mapping(value):
    return value if isinstance(value, dict) else {}


def _sequence(value):
    return value if isinstance(value, list) else []


def _current_hour_index(hourly_times, current_time):
    """Index of the hourly bucket that contains ``current_time``.

    Open-Meteo hourly buckets are ISO strings on the hour (``...T14:00``) and
    ``current.time`` is a local ISO timestamp, so the first 13 characters
    (date + hour) are enough to align them.
    """
    if not isinstance(current_time, str) or len(current_time) < 13:
        return None

    target = current_time[:13]
    for index, value in enumerate(hourly_times):
        if isinstance(value, str) and value[:13] == target:
            return index
    return None


def _accumulation_mm(values, index, hours):
    """Sum of ``hours`` hourly values ending at ``index``, or None if incomplete."""
    if index is None or hours < 1 or index - hours + 1 < 0:
        return None

    window = values[index - hours + 1 : index + 1]
    if len(window) != hours or not all(_is_number(value) for value in window):
        return None

    return round(sum(float(value) for value in window), 2)


def _hourly_forecast(hourly, index):
    times = _sequence(hourly.get("time"))
    precipitation = _sequence(hourly.get("precipitation"))
    rain = _sequence(hourly.get("rain"))
    probability = _sequence(hourly.get("precipitation_probability"))

    if index is None:
        return []

    def at(values, position):
        return values[position] if position < len(values) else None

    entries = []
    for offset in range(HOURLY_FORECAST_HOURS):
        position = index + offset
        if position >= len(times):
            break
        entries.append(
            {
                "time": times[position],
                "precipitation_mm": _round(at(precipitation, position)),
                "rain_mm": _round(at(rain, position)),
                "precipitation_probability_pct": _round(at(probability, position), 0),
            }
        )
    return entries


def _daily_forecast(daily, current_time):
    times = _sequence(daily.get("time"))
    totals = _sequence(daily.get("precipitation_sum"))
    probability = _sequence(daily.get("precipitation_probability_max"))

    # Past days are requested only to complete the hourly accumulation, so they
    # must not appear as forecast days.
    start_date = current_time[:10] if isinstance(current_time, str) else None

    entries = []
    for position, date in enumerate(times):
        if not isinstance(date, str):
            continue
        if start_date and date < start_date:
            continue
        entries.append(
            {
                "date": date,
                "precipitation_total_mm": _round(
                    totals[position] if position < len(totals) else None
                ),
                "precipitation_probability_max_pct": _round(
                    probability[position] if position < len(probability) else None, 0
                ),
            }
        )
        if len(entries) >= FORECAST_DAYS:
            break
    return entries


def _merged_units(*unit_blocks):
    merged = {}
    for block in unit_blocks:
        if isinstance(block, dict):
            merged.update(block)
    return merged


def _normalize(payload):
    """Turn an Open-Meteo response into the TerraPulse weather contract."""
    current = payload["current"]
    if not isinstance(current, dict):
        raise ValueError("missing current block")

    current_units = _mapping(payload.get("current_units"))
    hourly = _mapping(payload.get("hourly"))
    daily = _mapping(payload.get("daily"))

    hourly_index = _current_hour_index(
        _sequence(hourly.get("time")), current.get("time")
    )
    hourly_precipitation = _sequence(hourly.get("precipitation"))

    location = {
        "latitude": payload.get("latitude"),
        "longitude": payload.get("longitude"),
        "timezone": payload.get("timezone"),
        "utc_offset_seconds": payload.get("utc_offset_seconds"),
        "elevation": payload.get("elevation"),
    }

    rainfall = {
        "last_1h_mm": _accumulation_mm(hourly_precipitation, hourly_index, 1),
        "last_24h_mm": _accumulation_mm(hourly_precipitation, hourly_index, 24),
        "unit": current_units.get("precipitation", "mm"),
        "observed_at": current.get("time"),
        "basis": "Open-Meteo hourly precipitation in the location's timezone",
    }

    return {
        "success": True,
        "location": location,
        # Unchanged key: existing consumers read payload.current_weather.
        "current_weather": current,
        "units": _merged_units(
            _mapping(payload.get("daily_units")),
            _mapping(payload.get("hourly_units")),
            current_units,
        ),
        "rainfall": rainfall,
        "hourly_forecast": _hourly_forecast(hourly, hourly_index),
        "daily_forecast": _daily_forecast(daily, current.get("time")),
        "source": dict(SOURCE),
        "updated_at": datetime.now(timezone.utc)
        .replace(microsecond=0)
        .isoformat()
        .replace("+00:00", "Z"),
    }


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------


def get_current_weather(latitude, longitude, *, use_cache=True):
    """Current conditions plus rainfall accumulation and forecasts.

    Returns ``{"success": True, ...}`` on success and ``{"success": False,
    "error": ...}`` on any upstream failure; it never raises for network or
    payload problems so the route can map failures to 502.
    """
    latitude = float(latitude)
    longitude = float(longitude)
    cache_key = (latitude, longitude)

    if use_cache:
        cached = _cache_get(cache_key)
        if cached is not None:
            return cached

    params = {
        "latitude": latitude,
        "longitude": longitude,
        "current": CURRENT_FIELDS,
        "hourly": HOURLY_FIELDS,
        "daily": DAILY_FIELDS,
        "past_days": PAST_DAYS,
        "forecast_days": FORECAST_DAYS,
        "timezone": "auto",
    }

    try:
        response = requests.get(
            OPEN_METEO_URL,
            params=params,
            timeout=REQUEST_TIMEOUT_SECONDS,
        )
        response.raise_for_status()
    except requests.Timeout:
        return {
            "success": False,
            "error": "Weather service timed out. Please try again.",
        }
    except requests.RequestException:
        return {
            "success": False,
            "error": "Weather service is unavailable right now.",
        }

    try:
        payload = response.json()
        if not isinstance(payload, dict):
            raise ValueError("unexpected payload type")
        result = _normalize(payload)
    except (KeyError, TypeError, ValueError):
        return {
            "success": False,
            "error": "Weather service returned an unexpected response.",
        }

    # Only successful responses are cached, so a transient failure is retried.
    _cache_put(cache_key, result)
    return result
