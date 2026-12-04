"""Air Quality Intelligence service backed by the Open-Meteo Air Quality API.

Open-Meteo exposes modelled CAMS air-quality forecasts on a grid (not
street-level or station measurements). This service fetches the current
conditions, validates them, and caches them briefly. Missing pollutant
values are preserved as ``None`` and are never coerced to zero.
"""

import copy
import logging
import math
import threading
import time
from datetime import datetime

import requests

logger = logging.getLogger(__name__)

AIR_QUALITY_URL = "https://air-quality-api.open-meteo.com/v1/air-quality"
REQUEST_TIMEOUT_SECONDS = 15
AIR_QUALITY_CACHE_TTL_SECONDS = 300

CURRENT_VARIABLES = (
    "european_aqi",
    "us_aqi",
    "pm10",
    "pm2_5",
    "carbon_monoxide",
    "nitrogen_dioxide",
    "sulphur_dioxide",
    "ozone",
)

POLLUTANT_LABELS = {
    "pm2_5": "PM2.5",
    "pm10": "PM10",
    "carbon_monoxide": "Carbon monoxide (CO)",
    "nitrogen_dioxide": "Nitrogen dioxide (NO₂)",
    "ozone": "Ozone (O₃)",
    "sulphur_dioxide": "Sulphur dioxide (SO₂)",
}


class _TTLCache:
    def __init__(self, default_ttl_seconds=AIR_QUALITY_CACHE_TTL_SECONDS):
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


_air_quality_cache = _TTLCache()


def clear_air_quality_cache():
    _air_quality_cache.clear()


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


def _is_valid_number(value):
    return (
        isinstance(value, (int, float))
        and not isinstance(value, bool)
        and math.isfinite(value)
    )


def _fetch_air_quality(params):
    response = requests.get(
        AIR_QUALITY_URL,
        params=params,
        timeout=REQUEST_TIMEOUT_SECONDS,
    )
    response.raise_for_status()
    data = response.json()
    if not isinstance(data, dict):
        raise ValueError("Expected JSON object from Open-Meteo Air Quality API.")
    return data


def get_current_air_quality(latitude, longitude, cache_ttl_seconds=AIR_QUALITY_CACHE_TTL_SECONDS):
    """Fetch current air-quality conditions for a location.

    Returns a dict with ``success`` boolean. On success includes the raw
    current conditions, units, location and metadata. Missing values are
    preserved as ``None``.
    """
    lat, lon, coord_error = _validate_coordinates(latitude, longitude)
    if coord_error:
        return {"success": False, "error": coord_error}

    cache_key = ("air_quality", round(lat, 4), round(lon, 4))
    cached_result = _air_quality_cache.get(cache_key)
    if cached_result is not None:
        cached_result["cached"] = True
        return cached_result

    params = {
        "latitude": lat,
        "longitude": lon,
        "current": list(CURRENT_VARIABLES),
        "timezone": "auto",
    }

    try:
        data = _fetch_air_quality(params)
    except requests.RequestException as error:
        logger.warning("Open-Meteo air quality request failed: %s", error)
        return {
            "success": False,
            "error": "Unable to retrieve air quality data from upstream service.",
        }
    except (KeyError, ValueError, TypeError) as error:
        logger.warning("Invalid Open-Meteo air quality response: %s", error)
        return {
            "success": False,
            "error": "Received invalid response from air quality service.",
        }

    try:
        current = data.get("current")
        if not isinstance(current, dict):
            raise ValueError("Missing current conditions.")

        current_units = data.get("current_units")
        if not isinstance(current_units, dict):
            current_units = {}

        location = {
            "latitude": data.get("latitude", lat),
            "longitude": data.get("longitude", lon),
            "timezone": data.get("timezone"),
            "timezone_abbreviation": data.get("timezone_abbreviation"),
            "utc_offset_seconds": data.get("utc_offset_seconds"),
            "elevation": data.get("elevation"),
        }

        requested = list(CURRENT_VARIABLES)
        missing_variables = []
        for var in requested:
            if not _is_valid_number(current.get(var)):
                missing_variables.append(var)

        # Time stamp of the modelled current conditions.
        last_updated = current.get("time")

        result = {
            "success": True,
            "cached": False,
            "location": location,
            "current_air_quality": current,
            "units": current_units,
            "last_updated": last_updated,
            "metadata": {
                "source": "Open-Meteo Air Quality API",
                "data_sources": [
                    "CAMS European air quality forecast (EU, ~11 km)",
                    "CAMS global atmospheric composition forecast (global, ~45 km)",
                ],
                "model_resolution_note": (
                    "Modelled grid-cell forecast from CAMS, not a street-level "
                    "measurement or an on-site monitoring-station reading."
                ),
                "missing_variables": sorted(set(missing_variables)),
                "pollutant_labels": POLLUTANT_LABELS,
            },
        }
    except (KeyError, ValueError, TypeError) as error:
        logger.warning("Failed to structure air quality response: %s", error)
        return {
            "success": False,
            "error": "Received invalid response from air quality service.",
        }

    _air_quality_cache.set(cache_key, result, ttl_seconds=cache_ttl_seconds)
    return result
