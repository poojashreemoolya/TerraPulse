import unittest
from unittest.mock import Mock, patch

import requests

from backend.app import create_app
from backend.services.weather_service import (
    DAILY_VARIABLES,
    HOURLY_BASE_VARIABLES,
    OPTIONAL_SOIL_MOISTURE_VAR,
    clear_climate_cache,
    get_climate_series,
    get_current_weather,
)


def _sample_open_meteo_payload(include_soil_moisture=True, null_uv=False):
    hourly = {
        "time": [
            "2026-12-03T23:00",
            "2026-12-04T15:00",
            "2026-12-04T16:00",
        ],
        "temperature_2m": [22.1, 29.5, 28.0],
        "relative_humidity_2m": [70, 52, 58],
        "apparent_temperature": [23.0, 31.2, 29.4],
        "precipitation": [0.0, 0.2, 1.4],
        "rain": [0.0, 0.2, 1.4],
        "precipitation_probability": [10, 40, 80],
        "wind_speed_10m": [5.0, 11.2, 9.5],
        "cloud_cover": [20, 45, 75],
        "uv_index": [0.0, None, 2.1] if null_uv else [0.0, 6.5, 2.1],
    }
    if include_soil_moisture:
        hourly["soil_moisture_0_to_1cm"] = [0.21, 0.22, None]

    return {
        "latitude": 12.9716,
        "longitude": 77.5946,
        "timezone": "Asia/Kolkata",
        "timezone_abbreviation": "IST",
        "utc_offset_seconds": 19800,
        "current": {
            "time": "2026-12-04T15:00",
            "interval": 900,
            "temperature_2m": 29.5,
            "relative_humidity_2m": 52,
            "apparent_temperature": 31.2,
            "precipitation": 0.2,
            "rain": 0.2,
            "weather_code": 61,
            "wind_speed_10m": 11.2,
            "wind_direction_10m": 120,
        },
        "current_units": {
            "temperature_2m": "°C",
            "rain": "mm",
        },
        "hourly": hourly,
        "hourly_units": {
            "temperature_2m": "°C",
            "precipitation": "mm",
        },
        "daily": {
            "time": ["2026-12-03", "2026-12-04", "2026-12-05"],
            "temperature_2m_max": [30.0, 31.0, 29.5],
            "temperature_2m_min": [20.5, 21.0, 20.8],
            "apparent_temperature_max": [32.0, 33.1, 31.0],
            "apparent_temperature_min": [21.0, 22.0, 21.5],
            "uv_index_max": [7.0, 7.2, 6.4],
            "precipitation_sum": [0.0, 3.2, 12.5],
            "rain_sum": [0.0, 3.2, 12.5],
            "precipitation_probability_max": [15, 80, 90],
        },
        "daily_units": {
            "temperature_2m_max": "°C",
            "precipitation_sum": "mm",
        },
    }


class ClimateSeriesTests(unittest.TestCase):
    def setUp(self):
        clear_climate_cache()

    def tearDown(self):
        clear_climate_cache()

    def test_get_climate_series_success_and_split(self):
        mock_resp = Mock()
        mock_resp.raise_for_status.return_value = None
        mock_resp.json.return_value = _sample_open_meteo_payload()

        with patch("backend.services.weather_service.requests.get", return_value=mock_resp) as mock_get:
            result = get_climate_series(12.9716, 77.5946, past_days=2, forecast_days=4)

        self.assertTrue(result["success"])
        self.assertFalse(result["cached"])
        self.assertEqual(result["location"]["timezone"], "Asia/Kolkata")
        self.assertEqual(result["location"]["utc_offset_seconds"], 19800)
        self.assertEqual(result["reference_time"], "2026-12-04T15:00")

        # Verify request parameters sent to Open-Meteo
        _, kwargs = mock_get.call_args
        sent_params = kwargs["params"]
        self.assertEqual(sent_params["past_days"], 2)
        self.assertEqual(sent_params["forecast_days"], 4)
        self.assertEqual(sent_params["timezone"], "auto")
        for var in HOURLY_BASE_VARIABLES + (OPTIONAL_SOIL_MOISTURE_VAR,):
            self.assertIn(var, sent_params["hourly"])
        for var in DAILY_VARIABLES:
            self.assertIn(var, sent_params["daily"])

        # Recent model vs forecast split
        recent_hourly = result["recent_model_data"]["hourly"]
        forecast_hourly = result["forecast_data"]["hourly"]
        self.assertEqual([h["time"] for h in recent_hourly], ["2026-12-03T23:00", "2026-12-04T15:00"])
        self.assertEqual([h["time"] for h in forecast_hourly], ["2026-12-04T16:00"])

        recent_daily = result["recent_model_data"]["daily"]
        forecast_daily = result["forecast_data"]["daily"]
        self.assertEqual([d["time"] for d in recent_daily], ["2026-12-03"])
        self.assertEqual([d["time"] for d in forecast_daily], ["2026-12-04", "2026-12-05"])

    def test_missing_and_null_variables_preserved_without_inventing_values(self):
        payload = _sample_open_meteo_payload(include_soil_moisture=False, null_uv=True)
        # Drop precipitation_probability_max from daily and shorten precipitation_sum
        del payload["daily"]["precipitation_probability_max"]
        payload["daily"]["precipitation_sum"] = [0.0]

        mock_resp = Mock()
        mock_resp.raise_for_status.return_value = None
        mock_resp.json.return_value = payload

        with patch("backend.services.weather_service.requests.get", return_value=mock_resp):
            result = get_climate_series(12.9716, 77.5946)

        self.assertTrue(result["success"])
        self.assertIn("soil_moisture_0_to_1cm", result["metadata"]["missing_hourly_variables"])
        self.assertIn("precipitation_probability_max", result["metadata"]["missing_daily_variables"])

        # Null UV value remains None, never substituted
        self.assertIsNone(result["recent_model_data"]["hourly"][1]["uv_index"])
        self.assertIsNone(result["recent_model_data"]["hourly"][1]["soil_moisture_0_to_1cm"])

        # Truncated list pads missing entries with None
        self.assertEqual(result["recent_model_data"]["daily"][0]["precipitation_sum"], 0.0)
        self.assertIsNone(result["forecast_data"]["daily"][0]["precipitation_sum"])
        self.assertIsNone(result["forecast_data"]["daily"][0]["precipitation_probability_max"])

    def test_soil_moisture_unsupported_by_model_retries_cleanly(self):
        err_resp = Mock()
        err_resp.status_code = 400
        err_resp.json.return_value = {"error": True, "reason": "Variable soil_moisture_0_to_1cm not available"}
        http_err = requests.HTTPError("400 Bad Request", response=err_resp)

        bad_mock = Mock()
        bad_mock.raise_for_status.side_effect = http_err

        ok_mock = Mock()
        ok_mock.raise_for_status.return_value = None
        ok_mock.json.return_value = _sample_open_meteo_payload(include_soil_moisture=False)

        with patch("backend.services.weather_service.requests.get", side_effect=[bad_mock, ok_mock]) as mock_get:
            result = get_climate_series(12.9716, 77.5946, model="custom_model")

        self.assertTrue(result["success"])
        self.assertFalse(result["metadata"]["soil_moisture_supported"])
        self.assertIn("soil_moisture_0_to_1cm", result["metadata"]["missing_hourly_variables"])
        self.assertEqual(mock_get.call_count, 2)

    def test_invalid_parameters_rejected_without_http_calls(self):
        with patch("backend.services.weather_service.requests.get") as mock_get:
            for bad_call in [
                get_climate_series("abc", 77.59),
                get_climate_series(95, 77.59),
                get_climate_series(12.97, 185),
                get_climate_series(float("nan"), 77.59),
                get_climate_series(True, 77.59),
                get_climate_series(12.97, 77.59, past_days=-1),
                get_climate_series(12.97, 77.59, past_days=93),
                get_climate_series(12.97, 77.59, past_days=True),
                get_climate_series(12.97, 77.59, forecast_days=0),
                get_climate_series(12.97, 77.59, forecast_days=17),
                get_climate_series(12.97, 77.59, forecast_days=1.5),
                get_climate_series(12.97, 77.59, model="  "),
            ]:
                self.assertFalse(bad_call["success"], msg=bad_call)
                self.assertIn("error", bad_call)
        mock_get.assert_not_called()

    def test_upstream_failure_sanitized_and_not_cached(self):
        with patch(
            "backend.services.weather_service.requests.get",
            side_effect=requests.RequestException("https://internal.upstream.example/secret?token=xyz"),
        ) as mock_get:
            first = get_climate_series(12.9716, 77.5946)
            second = get_climate_series(12.9716, 77.5946)

        self.assertFalse(first["success"])
        self.assertFalse(second["success"])
        self.assertNotIn("internal.upstream.example", first["error"])
        self.assertNotIn("secret", first["error"])
        self.assertEqual(mock_get.call_count, 2)

    def test_cache_hits_param_isolation_and_expiration(self):
        mock_resp = Mock()
        mock_resp.raise_for_status.return_value = None
        mock_resp.json.return_value = _sample_open_meteo_payload()

        fake_clock = [1000.0]

        def _monotonic():
            return fake_clock[0]

        with patch("backend.services.weather_service.time.monotonic", side_effect=_monotonic):
            with patch("backend.services.weather_service.requests.get", return_value=mock_resp) as mock_get:
                r1 = get_climate_series(12.9716, 77.5946, past_days=3, forecast_days=3, cache_ttl_seconds=60)
                r2 = get_climate_series(12.9716, 77.5946, past_days=3, forecast_days=3, cache_ttl_seconds=60)
                # Different forecast_days uses a distinct cache key
                r3 = get_climate_series(12.9716, 77.5946, past_days=3, forecast_days=5, cache_ttl_seconds=60)
                # Different coordinates use a distinct cache key
                r4 = get_climate_series(13.0827, 80.2707, past_days=3, forecast_days=3, cache_ttl_seconds=60)

                self.assertFalse(r1["cached"])
                self.assertTrue(r2["cached"])
                self.assertFalse(r3["cached"])
                self.assertFalse(r4["cached"])
                self.assertEqual(mock_get.call_count, 3)

                # Advance time past TTL -> cache entry expires
                fake_clock[0] += 61.0
                r5 = get_climate_series(12.9716, 77.5946, past_days=3, forecast_days=3, cache_ttl_seconds=60)
                self.assertFalse(r5["cached"])
                self.assertEqual(mock_get.call_count, 4)

    def test_existing_get_current_weather_and_api_weather_contract_preserved(self):
        mock_resp = Mock()
        mock_resp.raise_for_status.return_value = None
        mock_resp.json.return_value = {
            "latitude": 12.97,
            "longitude": 77.59,
            "timezone": "Asia/Kolkata",
            "current": {"temperature_2m": 30.1, "rain": 0.0},
            "current_units": {"temperature_2m": "°C", "rain": "mm"},
        }

        with patch("backend.services.weather_service.requests.get", return_value=mock_resp):
            direct = get_current_weather(12.97, 77.59)
            app = create_app({"TESTING": True, "INIT_DB": False})
            http_resp = app.test_client().get("/api/weather?lat=12.97&lon=77.59")

        expected = {
            "success": True,
            "location": {"latitude": 12.97, "longitude": 77.59, "timezone": "Asia/Kolkata"},
            "current_weather": {"temperature_2m": 30.1, "rain": 0.0},
            "units": {"temperature_2m": "°C", "rain": "mm"},
        }
        self.assertEqual(direct, expected)
        self.assertEqual(http_resp.status_code, 200)
        self.assertEqual(http_resp.get_json(), expected)


if __name__ == "__main__":
    unittest.main()
