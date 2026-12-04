from datetime import datetime, time as dt_time, timedelta, timezone
import logging
import math
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

if __package__ and "." in __package__:
    from .weather_service import get_climate_series
else:
    from services.weather_service import get_climate_series

logger = logging.getLogger(__name__)

OVERNIGHT_START_HOUR = 20
OVERNIGHT_END_HOUR = 6


def _is_valid_number(value):
    return (
        isinstance(value, (int, float))
        and not isinstance(value, bool)
        and math.isfinite(value)
    )


def _resolve_local_timezone(location):
    if not isinstance(location, dict):
        return timezone.utc

    tz_name = location.get("timezone")
    if isinstance(tz_name, str) and tz_name.strip():
        try:
            return ZoneInfo(tz_name.strip())
        except (ZoneInfoNotFoundError, ValueError):
            logger.debug("Unknown timezone %r; falling back to utc_offset_seconds.", tz_name)

    offset_seconds = location.get("utc_offset_seconds")
    if _is_valid_number(offset_seconds):
        return timezone(timedelta(seconds=int(offset_seconds)))

    return timezone.utc


def _parse_iso_timestamp(raw_value, default_tz):
    if not isinstance(raw_value, str) or not raw_value.strip():
        return None
    normalized = raw_value.strip()
    # Treat pure dates (YYYY-MM-DD) as non-hourly timestamps
    if len(normalized) <= 10 and "T" not in normalized and " " not in normalized:
        return None
    try:
        parsed = datetime.fromisoformat(normalized)
    except ValueError:
        return None

    if parsed.tzinfo is None:
        return parsed.replace(tzinfo=default_tz)
    return parsed.astimezone(default_tz)


def _count_hourly_slots(start_dt, end_dt):
    """Count expected whole-hour ticks falling within [start_dt, end_dt)."""
    start_utc = start_dt.astimezone(timezone.utc)
    end_utc = end_dt.astimezone(timezone.utc)
    duration_seconds = (end_utc - start_utc).total_seconds()
    if duration_seconds <= 0:
        return 0, 0.0

    # Align first tick to start_utc (or next top-of-hour if start_utc is mid-hour)
    if start_utc.minute == 0 and start_utc.second == 0 and start_utc.microsecond == 0:
        first_tick = start_utc
    else:
        first_tick = start_utc.replace(minute=0, second=0, microsecond=0) + timedelta(hours=1)

    if first_tick >= end_utc:
        expected_samples = 0
    else:
        remaining_seconds = (end_utc - first_tick).total_seconds()
        expected_samples = int(math.ceil(remaining_seconds / 3600.0))

    return expected_samples, round(duration_seconds / 3600.0, 2)


def _compute_overnight_window(ref_dt, local_tz):
    """
    Compute the most recent overnight window (20:00 -> 06:00 local time).
    If ref_dt is between 00:00 and 06:00 local time, ends at ref_dt.
    """
    local_ref = ref_dt.astimezone(local_tz)
    local_date = local_ref.date()

    if local_ref.hour >= OVERNIGHT_END_HOUR:
        start_naive = datetime.combine(local_date - timedelta(days=1), dt_time(OVERNIGHT_START_HOUR, 0))
        end_naive = datetime.combine(local_date, dt_time(OVERNIGHT_END_HOUR, 0))
        window_start = start_naive.replace(tzinfo=local_tz)
        window_end = end_naive.replace(tzinfo=local_tz)
    else:
        start_naive = datetime.combine(local_date - timedelta(days=1), dt_time(OVERNIGHT_START_HOUR, 0))
        window_start = start_naive.replace(tzinfo=local_tz)
        window_end = local_ref

    return window_start, window_end


def _parse_series(records, local_tz):
    parsed = []
    if not isinstance(records, list):
        return parsed
    for item in records:
        if not isinstance(item, dict):
            continue
        ts = _parse_iso_timestamp(item.get("time"), local_tz)
        if ts is None:
            continue
        parsed.append((ts.astimezone(timezone.utc), ts, item))
    return parsed


def _evaluate_window(
    parsed_records,
    variable_name,
    window_start,
    window_end,
    aggregator,
    inclusive_start=False,
    inclusive_end=True,
    expected_samples_override=None,
    expected_duration_override=None,
):
    start_utc = window_start.astimezone(timezone.utc)
    end_utc = window_end.astimezone(timezone.utc)

    duration_hours = (
        expected_duration_override
        if expected_duration_override is not None
        else round(max(0.0, (end_utc - start_utc).total_seconds()) / 3600.0, 2)
    )
    expected_samples = (
        expected_samples_override
        if expected_samples_override is not None
        else max(0, int(round(duration_hours)))
    )

    in_window = []
    valid_values = []
    for ts_utc, _ts_local, record in parsed_records:
        after_start = ts_utc >= start_utc if inclusive_start else ts_utc > start_utc
        before_end = ts_utc <= end_utc if inclusive_end else ts_utc < end_utc
        if after_start and before_end:
            in_window.append(record)
            val = record.get(variable_name)
            if _is_valid_number(val):
                valid_values.append(float(val))

    records_in_window = len(in_window)
    valid_count = len(valid_values)

    if valid_count == 0:
        value = None
        status = "missing"
    elif expected_samples > 0 and valid_count < expected_samples:
        value = round(aggregator(valid_values), 2)
        status = "partial"
    else:
        value = round(aggregator(valid_values), 2)
        status = "complete"

    coverage_ratio = (
        round(min(1.0, valid_count / expected_samples), 4)
        if expected_samples > 0
        else 0.0
    )

    coverage_info = {
        "status": status,
        "expected_samples": expected_samples,
        "records_in_window": records_in_window,
        "valid_samples": valid_count,
        "coverage_ratio": coverage_ratio,
        "expected_duration_hours": duration_hours,
        "window_start": window_start.isoformat(),
        "window_end": window_end.isoformat(),
    }
    return value, coverage_info


def extract_climate_features(climate_series):
    """
    Extract recent-model and forecast climate features from get_climate_series() output.
    Does not compute risk scores or invent substitute measurements.
    """
    if not isinstance(climate_series, dict):
        return {"success": False, "error": "Invalid climate series payload."}

    if not climate_series.get("success"):
        return {
            "success": False,
            "error": climate_series.get("error", "Climate series retrieval failed."),
        }

    location = climate_series.get("location")
    if not isinstance(location, dict):
        location = {}

    local_tz = _resolve_local_timezone(location)
    ref_raw = climate_series.get("reference_time")
    ref_dt = _parse_iso_timestamp(ref_raw, local_tz)
    if ref_dt is None:
        return {
            "success": False,
            "error": "Climate series missing valid reference_time.",
        }

    recent_block = climate_series.get("recent_model_data")
    forecast_block = climate_series.get("forecast_data")
    recent_hourly = _parse_series(
        recent_block.get("hourly") if isinstance(recent_block, dict) else None,
        local_tz,
    )
    forecast_hourly = _parse_series(
        forecast_block.get("hourly") if isinstance(forecast_block, dict) else None,
        local_tz,
    )

    ref_utc = ref_dt.astimezone(timezone.utc)
    past_24h_start = (ref_utc - timedelta(hours=24)).astimezone(local_tz)
    past_72h_start = (ref_utc - timedelta(hours=72)).astimezone(local_tz)
    next_6h_end = (ref_utc + timedelta(hours=6)).astimezone(local_tz)
    next_24h_end = (ref_utc + timedelta(hours=24)).astimezone(local_tz)

    overnight_start, overnight_end = _compute_overnight_window(ref_dt, local_tz)
    overnight_expected_samples, overnight_duration_hours = _count_hourly_slots(
        overnight_start, overnight_end
    )

    feature_specs = [
        (
            "recent",
            "past_24h_rain_mm",
            recent_hourly,
            "rain",
            past_24h_start,
            ref_dt,
            sum,
            False,
            True,
            24,
            24.0,
        ),
        (
            "recent",
            "past_72h_rain_mm",
            recent_hourly,
            "rain",
            past_72h_start,
            ref_dt,
            sum,
            False,
            True,
            72,
            72.0,
        ),
        (
            "recent",
            "past_24h_max_temp_c",
            recent_hourly,
            "temperature_2m",
            past_24h_start,
            ref_dt,
            max,
            False,
            True,
            24,
            24.0,
        ),
        (
            "recent",
            "past_night_min_temp_c",
            recent_hourly,
            "temperature_2m",
            overnight_start,
            overnight_end,
            min,
            True,
            False,
            overnight_expected_samples,
            overnight_duration_hours,
        ),
        (
            "forecast",
            "next_6h_rain_mm",
            forecast_hourly,
            "rain",
            ref_dt,
            next_6h_end,
            sum,
            False,
            True,
            6,
            6.0,
        ),
        (
            "forecast",
            "next_24h_rain_mm",
            forecast_hourly,
            "rain",
            ref_dt,
            next_24h_end,
            sum,
            False,
            True,
            24,
            24.0,
        ),
        (
            "forecast",
            "next_24h_peak_rain_mm_per_hr",
            forecast_hourly,
            "rain",
            ref_dt,
            next_24h_end,
            max,
            False,
            True,
            24,
            24.0,
        ),
        (
            "forecast",
            "next_24h_max_apparent_temp_c",
            forecast_hourly,
            "apparent_temperature",
            ref_dt,
            next_24h_end,
            max,
            False,
            True,
            24,
            24.0,
        ),
        (
            "forecast",
            "next_24h_max_uv_index",
            forecast_hourly,
            "uv_index",
            ref_dt,
            next_24h_end,
            max,
            False,
            True,
            24,
            24.0,
        ),
    ]

    recent_context = {}
    forecast_context = {}
    window_coverage = {}
    missing_features = []
    partial_features = []

    units_block = climate_series.get("units")
    hourly_units = (
        units_block.get("hourly")
        if isinstance(units_block, dict) and isinstance(units_block.get("hourly"), dict)
        else {}
    )
    feature_units = {}

    for (
        group,
        feature_name,
        series,
        source_var,
        w_start,
        w_end,
        agg_fn,
        inc_start,
        inc_end,
        exp_samples,
        exp_duration,
    ) in feature_specs:
        value, coverage = _evaluate_window(
            series,
            source_var,
            w_start,
            w_end,
            agg_fn,
            inclusive_start=inc_start,
            inclusive_end=inc_end,
            expected_samples_override=exp_samples,
            expected_duration_override=exp_duration,
        )
        if group == "recent":
            recent_context[feature_name] = value
        else:
            forecast_context[feature_name] = value

        window_coverage[feature_name] = coverage
        if coverage["status"] == "missing":
            missing_features.append(feature_name)
        elif coverage["status"] == "partial":
            partial_features.append(feature_name)

        feature_units[feature_name] = hourly_units.get(source_var)

    upstream_meta = climate_series.get("metadata")
    if not isinstance(upstream_meta, dict):
        upstream_meta = {}

    source_name = upstream_meta.get("source") or "Open-Meteo Forecast API"
    limitations = [
        "Recent climate context is derived from Open-Meteo past_days model output, not ground-station rain gauges or street sensors.",
        "Hyperlocal drainage capacity, urban tree canopy/shade, and elevation micro-topography are not included in weather model series.",
    ]
    if missing_features:
        limitations.append(
            f"Features with zero valid samples returned null: {', '.join(missing_features)}."
        )
    if partial_features:
        limitations.append(
            f"Features computed from incomplete sample coverage: {', '.join(partial_features)}."
        )

    return {
        "success": True,
        "location": {
            "latitude": location.get("latitude"),
            "longitude": location.get("longitude"),
            "timezone": location.get("timezone"),
            "timezone_abbreviation": location.get("timezone_abbreviation"),
            "utc_offset_seconds": location.get("utc_offset_seconds"),
        },
        "reference_time": ref_dt.isoformat(),
        "recent_context": recent_context,
        "forecast_context": forecast_context,
        "units": feature_units,
        "data_quality": {
            "missing_features": missing_features,
            "partial_features": partial_features,
            "window_coverage": window_coverage,
        },
        "metadata": {
            "source": source_name,
            "data_sources": [
                f"{source_name} (recent_model_output via past_days)",
                f"{source_name} (forecast_model_output)",
            ],
            "soil_moisture_supported": upstream_meta.get("soil_moisture_supported"),
            "missing_upstream_hourly_variables": list(
                upstream_meta.get("missing_hourly_variables") or []
            ),
            "missing_upstream_daily_variables": list(
                upstream_meta.get("missing_daily_variables") or []
            ),
            "limitations": limitations,
        },
    }


def get_climate_features(latitude, longitude, past_days=3, forecast_days=3):
    """Fetch climate series for coordinates and extract climate features."""
    series = get_climate_series(
        latitude,
        longitude,
        past_days=past_days,
        forecast_days=forecast_days,
    )
    return extract_climate_features(series)
