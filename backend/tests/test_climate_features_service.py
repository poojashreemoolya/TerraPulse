from datetime import datetime, timedelta
import json
import unittest
from unittest.mock import patch

from backend.services.climate_features_service import (
    extract_climate_features,
    get_climate_features,
)


def _build_climate_series(
    ref_time_str="2026-12-04T15:00",
    past_hours=72,
    forecast_hours=24,
    tz_name="Asia/Kolkata",
    tz_abbr="IST",
    utc_offset_seconds=19800,
    rain_past=0.5,
    rain_forecast=1.0,
    temp_past=28.0,
    night_temp=21.0,
    apparent_forecast=34.5,
    uv_forecast=7.5,
):
    ref_dt = datetime.fromisoformat(ref_time_str.replace("Z", "+00:00")).replace(tzinfo=None)

    recent_hourly = []
    for offset in range(past_hours - 1, -1, -1):
        ts = ref_dt - timedelta(hours=offset)
        hour_temp = night_temp if (ts.hour >= 20 or ts.hour < 6) else temp_past
        recent_hourly.append(
            {
                "time": ts.isoformat(timespec="minutes"),
                "temperature_2m": hour_temp,
                "relative_humidity_2m": 60,
                "apparent_temperature": hour_temp + 2.0,
                "precipitation": rain_past,
                "rain": rain_past,
                "precipitation_probability": 30,
                "wind_speed_10m": 8.0,
                "cloud_cover": 40,
                "uv_index": 3.0,
                "soil_moisture_0_to_1cm": 0.25,
            }
        )

    forecast_hourly = []
    for offset in range(1, forecast_hours + 1):
        ts = ref_dt + timedelta(hours=offset)
        hour_rain = rain_forecast * 3.0 if offset == 4 else rain_forecast
        forecast_hourly.append(
            {
                "time": ts.isoformat(timespec="minutes"),
                "temperature_2m": 31.0,
                "relative_humidity_2m": 55,
                "apparent_temperature": apparent_forecast if offset == 2 else 30.0,
                "precipitation": hour_rain,
                "rain": hour_rain,
                "precipitation_probability": 70,
                "wind_speed_10m": 10.0,
                "cloud_cover": 50,
                "uv_index": uv_forecast if offset == 3 else 2.0,
                "soil_moisture_0_to_1cm": 0.28,
            }
        )

    return {
        "success": True,
        "cached": False,
        "location": {
            "latitude": 12.9716,
            "longitude": 77.5946,
            "timezone": tz_name,
            "timezone_abbreviation": tz_abbr,
            "utc_offset_seconds": utc_offset_seconds,
        },
        "request_params": {"past_days": 3, "forecast_days": 3, "model": None},
        "reference_time": ref_time_str,
        "current_weather": {"time": ref_time_str, "temperature_2m": temp_past},
        "recent_model_data": {
            "data_type": "recent_model_output",
            "note": "Model-assimilated/past-forecast window via Open-Meteo past_days; not station measurements.",
            "hourly": recent_hourly,
            "daily": [],
        },
        "forecast_data": {
            "data_type": "forecast_model_output",
            "note": "Forward forecast output via Open-Meteo Forecast API.",
            "hourly": forecast_hourly,
            "daily": [],
        },
        "units": {
            "current": {"temperature_2m": "°C"},
            "hourly": {
                "rain": "mm",
                "temperature_2m": "°C",
                "apparent_temperature": "°C",
                "uv_index": "",
            },
            "daily": {},
        },
        "metadata": {
            "source": "Open-Meteo Forecast API",
            "soil_moisture_supported": True,
            "missing_hourly_variables": [],
            "missing_daily_variables": [],
        },
    }


class ClimateFeaturesServiceTests(unittest.TestCase):
    def test_complete_recent_and_forecast_feature_extraction(self):
        series = _build_climate_series()
        features = extract_climate_features(series)

        self.assertTrue(features["success"])
        self.assertEqual(features["recent_context"]["past_24h_rain_mm"], 12.0)
        self.assertEqual(features["recent_context"]["past_72h_rain_mm"], 36.0)
        self.assertEqual(features["recent_context"]["past_24h_max_temp_c"], 28.0)
        self.assertEqual(features["recent_context"]["past_night_min_temp_c"], 21.0)

        # Forecast: offset 4 has 3.0 mm, all others 1.0 mm -> next_6h = 5*1 + 3 = 8.0, next_24h = 23*1 + 3 = 26.0
        self.assertEqual(features["forecast_context"]["next_6h_rain_mm"], 8.0)
        self.assertEqual(features["forecast_context"]["next_24h_rain_mm"], 26.0)
        self.assertEqual(features["forecast_context"]["next_24h_peak_rain_mm_per_hr"], 3.0)
        self.assertEqual(features["forecast_context"]["next_24h_max_apparent_temp_c"], 34.5)
        self.assertEqual(features["forecast_context"]["next_24h_max_uv_index"], 7.5)

        self.assertEqual(features["data_quality"]["missing_features"], [])
        self.assertEqual(features["data_quality"]["partial_features"], [])
        cov_24 = features["data_quality"]["window_coverage"]["past_24h_rain_mm"]
        self.assertEqual(cov_24["expected_samples"], 24)
        self.assertEqual(cov_24["valid_samples"], 24)
        self.assertEqual(cov_24["coverage_ratio"], 1.0)
        self.assertEqual(cov_24["status"], "complete")

        # Preserves metadata and limitations, and serializes to strict JSON
        self.assertEqual(features["metadata"]["source"], "Open-Meteo Forecast API")
        self.assertTrue(features["metadata"]["soil_moisture_supported"])
        self.assertTrue(len(features["metadata"]["limitations"]) >= 2)
        json.dumps(features, allow_nan=False)

    def test_partial_vs_missing_features_distinguished_and_null_not_zero(self):
        # Only 8 past hours available (08:00..15:00 -> 0 samples in 20:00..06:00 overnight window)
        series = _build_climate_series(past_hours=8, forecast_hours=24)
        for rec in series["forecast_data"]["hourly"]:
            rec["uv_index"] = None
            rec["rain"] = None
        # Add invalid/non-numeric entries that must be ignored rather than coerced
        series["recent_model_data"]["hourly"][0]["rain"] = None
        series["recent_model_data"]["hourly"][1]["rain"] = float("nan")
        series["recent_model_data"]["hourly"][2]["rain"] = True

        features = extract_climate_features(series)
        self.assertTrue(features["success"])

        # Zero valid samples -> None (null), listed in missing_features, NOT partial_features
        self.assertIsNone(features["forecast_context"]["next_6h_rain_mm"])
        self.assertIsNone(features["forecast_context"]["next_24h_rain_mm"])
        self.assertIsNone(features["forecast_context"]["next_24h_peak_rain_mm_per_hr"])
        self.assertIsNone(features["forecast_context"]["next_24h_max_uv_index"])
        self.assertIsNone(features["recent_context"]["past_night_min_temp_c"])

        for missing_name in [
            "past_night_min_temp_c",
            "next_6h_rain_mm",
            "next_24h_rain_mm",
            "next_24h_peak_rain_mm_per_hr",
            "next_24h_max_uv_index",
        ]:
            self.assertIn(missing_name, features["data_quality"]["missing_features"])
            self.assertNotIn(missing_name, features["data_quality"]["partial_features"])
            self.assertEqual(features["data_quality"]["window_coverage"][missing_name]["valid_samples"], 0)

        # Partial data: 5 valid rain samples out of 8 recent hours (expected 24 & 72) -> sum = 2.5
        self.assertEqual(features["recent_context"]["past_24h_rain_mm"], 2.5)
        self.assertEqual(features["recent_context"]["past_72h_rain_mm"], 2.5)
        self.assertIn("past_24h_rain_mm", features["data_quality"]["partial_features"])
        self.assertIn("past_72h_rain_mm", features["data_quality"]["partial_features"])
        self.assertIn("past_24h_max_temp_c", features["data_quality"]["partial_features"])
        self.assertNotIn("past_24h_rain_mm", features["data_quality"]["missing_features"])

        cov = features["data_quality"]["window_coverage"]["past_24h_rain_mm"]
        self.assertEqual(cov["status"], "partial")
        self.assertEqual(cov["expected_samples"], 24)
        self.assertEqual(cov["records_in_window"], 8)
        self.assertEqual(cov["valid_samples"], 5)
        self.assertEqual(cov["coverage_ratio"], round(5 / 24, 4))

    def test_overnight_window_local_timezone_early_morning_and_dst(self):
        # 1) Early-morning reference_time (03:00 local) -> 20:00 prev day to 03:00 (7h)
        early_series = _build_climate_series(ref_time_str="2026-12-04T03:00", past_hours=24, forecast_hours=6)
        early_features = extract_climate_features(early_series)
        night_cov = early_features["data_quality"]["window_coverage"]["past_night_min_temp_c"]
        self.assertEqual(night_cov["expected_duration_hours"], 7.0)
        self.assertEqual(night_cov["expected_samples"], 7)
        self.assertEqual(night_cov["valid_samples"], 7)
        self.assertEqual(night_cov["status"], "complete")

        # 2) DST spring-forward night in America/New_York (2026-03-08 02:00 skipped -> 20:00..06:00 is 9.0h)
        dst_series = _build_climate_series(
            ref_time_str="2026-03-08T12:00",
            past_hours=24,
            forecast_hours=6,
            tz_name="America/New_York",
            tz_abbr="EDT",
            utc_offset_seconds=-14400,
        )
        # Rebuild hourly timestamps cleanly in UTC for the DST transition so 01:00 EST -> 03:00 EDT is exact
        dst_ref_utc = datetime.fromisoformat("2026-03-08T16:00:00+00:00")
        dst_series["reference_time"] = "2026-03-08T12:00:00-04:00"
        dst_series["recent_model_data"]["hourly"] = [
            {
                "time": (dst_ref_utc - timedelta(hours=h)).isoformat(),
                "temperature_2m": 5.0 if h >= 6 else 12.0,
                "rain": 0.0,
            }
            for h in range(23, -1, -1)
        ]
        dst_features = extract_climate_features(dst_series)
        dst_night = dst_features["data_quality"]["window_coverage"]["past_night_min_temp_c"]
        self.assertEqual(dst_night["expected_duration_hours"], 9.0)
        self.assertEqual(dst_night["expected_samples"], 9)
        self.assertEqual(dst_night["valid_samples"], 9)
        self.assertEqual(dst_night["status"], "complete")

    def test_mixed_naive_and_aware_timestamps_respect_offsets(self):
        series = _build_climate_series(ref_time_str="2026-12-04T15:00:00+05:30", past_hours=2, forecast_hours=2)
        # 09:00Z == 14:30+05:30 (inside past_24h); 10:30Z == 16:00+05:30 (inside next_6h)
        # If offset were blindly stripped, 09:00 and 10:30 would still be misaligned relative to 15:00!
        series["recent_model_data"]["hourly"] = [
            {"time": "2026-12-04T09:00:00Z", "rain": 4.0, "temperature_2m": 27.0},
            {"time": "2026-12-04T15:00", "rain": 1.5, "temperature_2m": 29.0},
            # Future UTC timestamp 10:00Z == 15:30+05:30 must NOT leak into past_24h even though "10:00 < 15:00" numerically
            {"time": "2026-12-04T10:00:00Z", "rain": 99.0, "temperature_2m": 45.0},
        ]
        series["forecast_data"]["hourly"] = [
            {"time": "2026-12-04T10:30:00Z", "rain": 2.5, "apparent_temperature": 33.0, "uv_index": 5.0},
        ]

        features = extract_climate_features(series)
        self.assertEqual(features["recent_context"]["past_24h_rain_mm"], 5.5)
        self.assertEqual(features["recent_context"]["past_24h_max_temp_c"], 29.0)
        self.assertEqual(features["forecast_context"]["next_6h_rain_mm"], 2.5)

    def test_error_propagation_and_wrapper(self):
        err = extract_climate_features({"success": False, "error": "Upstream unavailable."})
        self.assertFalse(err["success"])
        self.assertEqual(err["error"], "Upstream unavailable.")

        bad = extract_climate_features("not-a-dict")
        self.assertFalse(bad["success"])

        sample = _build_climate_series()
        with patch("backend.services.climate_features_service.get_climate_series", return_value=sample) as mock_get:
            wrapped = get_climate_features(12.9716, 77.5946, past_days=3, forecast_days=3)
        mock_get.assert_called_once_with(12.9716, 77.5946, past_days=3, forecast_days=3)
        self.assertTrue(wrapped["success"])
        self.assertEqual(wrapped["recent_context"]["past_72h_rain_mm"], 36.0)


if __name__ == "__main__":
    unittest.main()
