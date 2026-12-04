import unittest
from unittest.mock import Mock, patch

import requests

from backend.app import create_app
from backend.services.air_quality_service import (
    AIR_QUALITY_CACHE_TTL_SECONDS,
    CURRENT_VARIABLES,
    clear_air_quality_cache,
    get_current_air_quality,
)


def _sample_payload():
    return {
        "latitude": 28.6,
        "longitude": 77.2,
        "timezone": "Asia/Kolkata",
        "timezone_abbreviation": "GMT+5:30",
        "utc_offset_seconds": 19800,
        "elevation": 214.0,
        "current": {
            "time": "2026-12-04T22:30",
            "interval": 3600,
            "european_aqi": 128,
            "us_aqi": 203,
            "pm10": 210.5,
            "pm2_5": 209.1,
            "carbon_monoxide": 3628.0,
            "nitrogen_dioxide": 111.7,
            "sulphur_dioxide": 111.7,
            "ozone": 3.0,
        },
        "current_units": {
            "european_aqi": "EAQI",
            "us_aqi": "USAQI",
            "pm10": "μg/m³",
            "pm2_5": "μg/m³",
            "carbon_monoxide": "μg/m³",
            "nitrogen_dioxide": "μg/m³",
            "sulphur_dioxide": "μg/m³",
            "ozone": "μg/m³",
        },
    }


class AirQualityServiceTests(unittest.TestCase):
    def setUp(self):
        clear_air_quality_cache()

    def tearDown(self):
        clear_air_quality_cache()

    def test_success_preserves_values_and_units(self):
        mock_resp = Mock()
        mock_resp.raise_for_status.return_value = None
        mock_resp.json.return_value = _sample_payload()

        with patch("backend.services.air_quality_service.requests.get", return_value=mock_resp) as mock_get:
            result = get_current_air_quality(28.6139, 77.209)

        self.assertTrue(result["success"])
        self.assertFalse(result["cached"])
        self.assertEqual(result["current_air_quality"]["us_aqi"], 203)
        self.assertEqual(result["current_air_quality"]["european_aqi"], 128)
        self.assertEqual(result["units"]["pm2_5"], "μg/m³")
        self.assertEqual(result["last_updated"], "2026-12-04T22:30")
        self.assertEqual(result["metadata"]["missing_variables"], [])
        # request params
        _, kwargs = mock_get.call_args
        self.assertIn("current", kwargs["params"])
        self.assertEqual(kwargs["params"]["timezone"], "auto")

    def test_missing_values_preserved_not_zero(self):
        payload = _sample_payload()
        payload["current"]["ozone"] = None
        del payload["current"]["sulphur_dioxide"]
        mock_resp = Mock()
        mock_resp.raise_for_status.return_value = None
        mock_resp.json.return_value = payload

        with patch("backend.services.air_quality_service.requests.get", return_value=mock_resp):
            result = get_current_air_quality(28.6139, 77.209)

        self.assertTrue(result["success"])
        self.assertIsNone(result["current_air_quality"]["ozone"])
        self.assertIsNone(result["current_air_quality"].get("sulphur_dioxide"))
        self.assertIn("ozone", result["metadata"]["missing_variables"])
        self.assertIn("sulphur_dioxide", result["metadata"]["missing_variables"])

    def test_invalid_coordinates(self):
        with patch("backend.services.air_quality_service.requests.get") as mock_get:
            for bad in [
                get_current_air_quality("abc", 77.59),
                get_current_air_quality(91, 77.59),
                get_current_air_quality(12.97, 181),
                get_current_air_quality(float("nan"), 77.59),
                get_current_air_quality(True, 77.59),
            ]:
                self.assertFalse(bad["success"])
                self.assertIn("error", bad)
        mock_get.assert_not_called()

    def test_upstream_failure_sanitized_and_not_cached(self):
        with patch(
            "backend.services.air_quality_service.requests.get",
            side_effect=requests.RequestException("https://internal.upstream.example/secret?token=xyz"),
        ) as mock_get:
            first = get_current_air_quality(28.6139, 77.209)
            second = get_current_air_quality(28.6139, 77.209)

        self.assertFalse(first["success"])
        self.assertFalse(second["success"])
        self.assertNotIn("internal.upstream.example", first["error"])
        self.assertEqual(mock_get.call_count, 2)

    def test_cache_hit(self):
        mock_resp = Mock()
        mock_resp.raise_for_status.return_value = None
        mock_resp.json.return_value = _sample_payload()

        fake_clock = [1000.0]

        def _monotonic():
            return fake_clock[0]

        with patch("backend.services.air_quality_service.time.monotonic", side_effect=_monotonic):
            with patch("backend.services.air_quality_service.requests.get", return_value=mock_resp) as mock_get:
                r1 = get_current_air_quality(28.6139, 77.209, cache_ttl_seconds=60)
                r2 = get_current_air_quality(28.6139, 77.209, cache_ttl_seconds=60)
                self.assertFalse(r1["cached"])
                self.assertTrue(r2["cached"])
                self.assertEqual(mock_get.call_count, 1)

                fake_clock[0] += 61.0
                r3 = get_current_air_quality(28.6139, 77.209, cache_ttl_seconds=60)
                self.assertFalse(r3["cached"])
                self.assertEqual(mock_get.call_count, 2)

    def test_all_current_variables_requested(self):
        mock_resp = Mock()
        mock_resp.raise_for_status.return_value = None
        mock_resp.json.return_value = _sample_payload()

        with patch("backend.services.air_quality_service.requests.get", return_value=mock_resp) as mock_get:
            get_current_air_quality(28.6139, 77.209)

        _, kwargs = mock_get.call_args
        sent_current = kwargs["params"]["current"]
        for var in CURRENT_VARIABLES:
            self.assertIn(var, sent_current)


if __name__ == "__main__":
    unittest.main()
