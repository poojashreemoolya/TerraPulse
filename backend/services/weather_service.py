import copy
from datetime import datetime, timedelta, timezone
import logging
import math
import threading
import time

import requests

logger = logging.getLogger(__name__)

OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"
REQUEST_TIMEOUT_SECONDS = 15
CLIMATE_CACHE_TTL_SECONDS = 300
MAX_PAST_DAYS = 92
MAX_FORECAST_DAYS = 16

CURRENT_VARIABLES = (
    "temperature_2m",
    "relative_humidity_2m",
    "apparent_temperature",
    "precipitation",
    "rain",
    "weather_code",
    "wind_speed_10m",
    "wind_direction_10m",
)

HOURLY_BASE_VARIABLES = (
    "temperature_2m",
    "relative_humidity_2m",
    "apparent_temperature",
    "precipitation",
    "rain",
    "precipitation_probability",
    "wind_speed_10m",
    "cloud_cover",
    "uv_index",
)

OPTIONAL_SOIL_MOISTURE_VAR = "soil_moisture_0_to_1cm"

DAILY_VARIABLES = (
    "temperature_2m_max",
    "temperature_2m_min",
    "apparent_temperature_max",
    "apparent_temperature_min",
    "uv_index_max",
    "precipitation_sum",
    "rain_sum",
    "precipitation_probability_max",
)


class _TTLCache:
    """Thread-safe in-memory cache with per-entry monotonic TTL expiration."""

    def __init__(self, default_ttl_seconds=CLIMATE_CACHE_TTL_SECONDS):
        self._default_ttl = default_ttl_seconds
        self._entries = {}
        self._lock = threading.Lock()

    def get(self, key):
        now = time.monotonic()
        with self._lock:
            entry = self._entries.get(key)
            if entry is None:
                return None
            expires_at, payload = entry
            if now >= expires_at:
                del self._entries[key]
                return None
            return copy.deepcopy(payload)

    def set(self, key, value, ttl_seconds=None):
        ttl = self._default_ttl if ttl_seconds is None else ttl_seconds
        if ttl <= 0:
            return
        expires_at = time.monotonic() + ttl
        with self._lock:
            self._entries[key] = (expires_at, copy.deepcopy(value))

    def clear(self):
        with self._lock:
            self._entries.clear()


_climate_cache = _TTLCache()


def clear_climate_cache():
    """Clear all cached climate series entries."""
    _climate_cache.clear()


def _validate_coordinates(latitude, longitude):
    if isinstance(latitude, bool) or isinstance(longitude, bool):
        return None, None, "Invalid latitude or longitude."
    try:
        lat = float(latitude)
        lon = float(longitude)
    except (TypeError, ValueError):
        return None, None, "Please provide valid lat and lon parameters."

    if not math.isfinite(lat) or not (-90.0 <= lat <= 90.0):
        return None, None, "Invalid latitude."
    if not math.isfinite(lon) or not (-180.0 <= lon <= 180.0):
        return None, None, "Invalid longitude."
    return lat, lon, None


def _validate_day_window(past_days, forecast_days):
    if isinstance(past_days, bool) or not isinstance(past_days, int):
        return "past_days must be an integer."
    if not (0 <= past_days <= MAX_PAST_DAYS):
        return f"past_days must be between 0 and {MAX_PAST_DAYS}."

    if isinstance(forecast_days, bool) or not isinstance(forecast_days, int):
        return "forecast_days must be an integer."
    if not (1 <= forecast_days <= MAX_FORECAST_DAYS):
        return f"forecast_days must be between 1 and {MAX_FORECAST_DAYS}."

    return None


def _resolve_reference_time(data):
    current = data.get("current")
    if isinstance(current, dict) and isinstance(current.get("time"), str):
        try:
            ref_dt = datetime.fromisoformat(current["time"]).replace(tzinfo=None)
            return current["time"], ref_dt
        except ValueError:
            pass

    offset_seconds = data.get("utc_offset_seconds", 0)
    if not isinstance(offset_seconds, (int, float)) or isinstance(offset_seconds, bool):
        offset_seconds = 0
    local_now = datetime.now(timezone.utc) + timedelta(seconds=offset_seconds)
    naive_now = local_now.replace(tzinfo=None, second=0, microsecond=0)
    return naive_now.isoformat(timespec="minutes"), naive_now


def _extract_records(block, time_key, variables):
    if not isinstance(block, dict):
        return [], list(variables)

    times = block.get(time_key)
    if not isinstance(times, list):
        return [], list(variables)

    missing_variables = [var for var in variables if not isinstance(block.get(var), list)]
    records = []
    for idx, timestamp in enumerate(times):
        if timestamp is None:
            continue
        record = {time_key: timestamp}
        for var in variables:
            series = block.get(var)
            if isinstance(series, list) and idx < len(series):
                record[var] = series[idx]
            else:
                record[var] = None
        records.append(record)

    return records, missing_variables


def _split_hourly_series(records, ref_dt):
    recent = []
    forecast = []
    for record in records:
        ts_raw = record.get("time")
        if not isinstance(ts_raw, str):
            continue
        try:
            ts_dt = datetime.fromisoformat(ts_raw).replace(tzinfo=None)
        except ValueError:
            continue
        if ts_dt <= ref_dt:
            recent.append(record)
        else:
            forecast.append(record)
    return recent, forecast


def _split_daily_series(records, ref_date):
    recent = []
    forecast = []
    for record in records:
        date_raw = record.get("time")
        if not isinstance(date_raw, str):
            continue
        try:
            rec_date = datetime.fromisoformat(date_raw).date()
        except ValueError:
            continue
        if rec_date < ref_date:
            recent.append(record)
        else:
            forecast.append(record)
    return recent, forecast


def _fetch_open_meteo(params):
    response = requests.get(
        OPEN_METEO_URL,
        params=params,
        timeout=REQUEST_TIMEOUT_SECONDS,
    )
    response.raise_for_status()
    data = response.json()
    if not isinstance(data, dict):
        raise ValueError("Expected JSON object from Open-Meteo.")
    return data


def _is_unsupported_soil_moisture_error(http_error):
    response = getattr(http_error, "response", None)
    if response is None or getattr(response, "status_code", None) != 400:
        return False
    try:
        payload = response.json()
        reason = str(payload.get("reason", ""))
    except ValueError:
        reason = str(getattr(response, "text", ""))
    return OPTIONAL_SOIL_MOISTURE_VAR in reason


def get_current_weather(latitude, longitude):
    """
    Fetch current weather conditions for a given location.
    """
    params = {
        "latitude": latitude,
        "longitude": longitude,
        "current": list(CURRENT_VARIABLES),
        "timezone": "auto",
    }

    try:
        data = _fetch_open_meteo(params)

        return {
            "success": True,
            "location": {
                "latitude": data["latitude"],
                "longitude": data["longitude"],
                "timezone": data["timezone"],
            },
            "current_weather": data["current"],
            "units": data["current_units"],
        }

    except requests.RequestException as error:
        logger.warning("Open-Meteo request failed: %s", error)
        return {
            "success": False,
            "error": "Unable to retrieve weather data from upstream service.",
        }

    except (KeyError, ValueError, TypeError) as error:
        logger.warning("Invalid Open-Meteo response structure: %s", error)
        return {
            "success": False,
            "error": "Received invalid response from weather service.",
        }


def get_climate_series(
    latitude,
    longitude,
    past_days=3,
    forecast_days=3,
    include_soil_moisture=True,
    model=None,
    cache_ttl_seconds=CLIMATE_CACHE_TTL_SECONDS,
):
    """
    Fetch hourly and daily recent-model + forecast climate series from Open-Meteo.
    Clearly separates recent past model output from forward forecast data.
    """
    lat, lon, coord_error = _validate_coordinates(latitude, longitude)
    if coord_error:
        return {"success": False, "error": coord_error}

    window_error = _validate_day_window(past_days, forecast_days)
    if window_error:
        return {"success": False, "error": window_error}

    if model is not None and (not isinstance(model, str) or not model.strip()):
        return {"success": False, "error": "model must be a non-empty string when provided."}

    normalized_model = model.strip() if isinstance(model, str) else None
    cache_key = (
        "climate_series",
        round(lat, 4),
        round(lon, 4),
        past_days,
        forecast_days,
        bool(include_soil_moisture),
        normalized_model,
    )

    cached_result = _climate_cache.get(cache_key)
    if cached_result is not None:
        cached_result["cached"] = True
        return cached_result

    hourly_vars = list(HOURLY_BASE_VARIABLES)
    if include_soil_moisture:
        hourly_vars.append(OPTIONAL_SOIL_MOISTURE_VAR)

    params = {
        "latitude": lat,
        "longitude": lon,
        "current": list(CURRENT_VARIABLES),
        "hourly": hourly_vars,
        "daily": list(DAILY_VARIABLES),
        "past_days": past_days,
        "forecast_days": forecast_days,
        "timezone": "auto",
    }
    if normalized_model:
        params["models"] = normalized_model

    soil_moisture_supported = bool(include_soil_moisture)
    try:
        try:
            data = _fetch_open_meteo(params)
        except requests.HTTPError as http_error:
            if include_soil_moisture and _is_unsupported_soil_moisture_error(http_error):
                logger.info(
                    "Selected Open-Meteo model does not support %s; retrying without it.",
                    OPTIONAL_SOIL_MOISTURE_VAR,
                )
                soil_moisture_supported = False
                params["hourly"] = list(HOURLY_BASE_VARIABLES)
                data = _fetch_open_meteo(params)
            else:
                raise
    except requests.RequestException as error:
        logger.warning("Open-Meteo climate series request failed: %s", error)
        return {
            "success": False,
            "error": "Unable to retrieve climate data from upstream service.",
        }
    except (KeyError, ValueError, TypeError) as error:
        logger.warning("Invalid Open-Meteo climate series response: %s", error)
        return {
            "success": False,
            "error": "Received invalid response from climate service.",
        }

    try:
        ref_time_str, ref_dt = _resolve_reference_time(data)
        expected_hourly = list(params["hourly"])
        hourly_records, missing_hourly = _extract_records(
            data.get("hourly"), "time", expected_hourly
        )
        daily_records, missing_daily = _extract_records(
            data.get("daily"), "time", DAILY_VARIABLES
        )

        recent_hourly, forecast_hourly = _split_hourly_series(hourly_records, ref_dt)
        recent_daily, forecast_daily = _split_daily_series(daily_records, ref_dt.date())

        if not soil_moisture_supported and include_soil_moisture:
            missing_hourly.append(OPTIONAL_SOIL_MOISTURE_VAR)

        result = {
            "success": True,
            "cached": False,
            "location": {
                "latitude": data.get("latitude", lat),
                "longitude": data.get("longitude", lon),
                "timezone": data.get("timezone"),
                "timezone_abbreviation": data.get("timezone_abbreviation"),
                "utc_offset_seconds": data.get("utc_offset_seconds"),
            },
            "request_params": {
                "past_days": past_days,
                "forecast_days": forecast_days,
                "model": normalized_model,
            },
            "reference_time": ref_time_str,
            "current_weather": data.get("current"),
            "recent_model_data": {
                "data_type": "recent_model_output",
                "note": "Model-assimilated/past-forecast window via Open-Meteo past_days; not station measurements.",
                "hourly": recent_hourly,
                "daily": recent_daily,
            },
            "forecast_data": {
                "data_type": "forecast_model_output",
                "note": "Forward forecast output via Open-Meteo Forecast API.",
                "hourly": forecast_hourly,
                "daily": forecast_daily,
            },
            "units": {
                "current": data.get("current_units") or {},
                "hourly": data.get("hourly_units") or {},
                "daily": data.get("daily_units") or {},
            },
            "metadata": {
                "source": "Open-Meteo Forecast API",
                "soil_moisture_supported": soil_moisture_supported,
                "missing_hourly_variables": sorted(set(missing_hourly)),
                "missing_daily_variables": sorted(set(missing_daily)),
            },
        }
    except (KeyError, ValueError, TypeError) as error:
        logger.warning("Failed to structure Open-Meteo climate series: %s", error)
        return {
            "success": False,
            "error": "Received invalid response from climate service.",
        }

    _climate_cache.set(cache_key, result, ttl_seconds=cache_ttl_seconds)
    return result
