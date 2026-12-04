import subprocess
import sys
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import requests

from backend.app import create_app
from backend.services.weather_service import clear_climate_cache
from backend.tests.test_climate_features_service import _build_climate_series


class ClimateContextRouteTests(unittest.TestCase):
    def setUp(self):
        clear_climate_cache()
        self.app = create_app(
            {
                "TESTING": True,
                "INIT_DB": False,
                "RATE_LIMIT_PUBLIC_MAX": 10,
                "RATE_LIMIT_PUBLIC_WINDOW_SECONDS": 60,
            }
        )
        self.client = self.app.test_client()

    def tearDown(self):
        clear_climate_cache()

    def test_climate_context_success_response_structure(self):
        series = _build_climate_series()
        with patch("backend.services.climate_features_service.get_climate_series", return_value=series) as mock_series:
            resp = self.client.get("/api/climate/context?lat=12.9716&lon=77.5946")

        mock_series.assert_called_once_with(12.9716, 77.5946, past_days=3, forecast_days=3)
        self.assertEqual(resp.status_code, 200)
        body = resp.get_json()
        self.assertTrue(body["success"])
        for key in (
            "location",
            "reference_time",
            "recent_context",
            "forecast_context",
            "units",
            "data_quality",
            "metadata",
        ):
            self.assertIn(key, body)
        self.assertEqual(body["recent_context"]["past_24h_rain_mm"], 12.0)
        self.assertEqual(body["forecast_context"]["next_24h_rain_mm"], 26.0)

    def test_climate_context_missing_and_invalid_coordinates(self):
        for path in [
            "/api/climate/context",
            "/api/climate/context?lat=12.97",
            "/api/climate/context?lon=77.59",
            "/api/climate/context?lat=abc&lon=77.59",
            "/api/climate/context?lat=91&lon=77.59",
            "/api/climate/context?lat=-91&lon=77.59",
            "/api/climate/context?lat=12.97&lon=181",
            "/api/climate/context?lat=nan&lon=77.59",
            "/api/climate/context?lat=inf&lon=77.59",
        ]:
            resp = self.client.get(path)
            self.assertEqual(resp.status_code, 400, msg=path)
            body = resp.get_json()
            self.assertFalse(body["success"])
            self.assertIn("error", body)

    def test_climate_context_upstream_failure_sanitized(self):
        with patch(
            "backend.services.weather_service.requests.get",
            side_effect=requests.RequestException("https://internal.provider.local/secret-key"),
        ):
            resp = self.client.get("/api/climate/context?lat=12.9716&lon=77.5946")

        self.assertEqual(resp.status_code, 502)
        body = resp.get_json()
        self.assertFalse(body["success"])
        self.assertNotIn("internal.provider.local", body["error"])
        self.assertNotIn("secret-key", body["error"])

    def test_climate_context_rate_limiting(self):
        rl_app = create_app(
            {
                "TESTING": True,
                "INIT_DB": False,
                "RATE_LIMIT_PUBLIC_MAX": 2,
                "RATE_LIMIT_PUBLIC_WINDOW_SECONDS": 60,
            }
        )
        rl_client = rl_app.test_client()
        series = _build_climate_series()
        with patch("backend.services.climate_features_service.get_climate_series", return_value=series):
            self.assertEqual(rl_client.get("/api/climate/context?lat=12.97&lon=77.59").status_code, 200)
            self.assertEqual(rl_client.get("/api/climate/context?lat=12.97&lon=77.59").status_code, 200)
            r3 = rl_client.get("/api/climate/context?lat=12.97&lon=77.59")

        self.assertEqual(r3.status_code, 429)
        self.assertIn("Retry-After", r3.headers)
        self.assertEqual(r3.headers.get("X-RateLimit-Remaining"), "0")
        self.assertFalse(r3.get_json()["success"])

    def test_existing_weather_and_health_preserved_and_backend_dir_import(self):
        health = self.client.get("/api/health")
        self.assertEqual(health.status_code, 200)
        self.assertTrue(health.get_json()["success"])

        mock_resp = Mock()
        mock_resp.raise_for_status.return_value = None
        mock_resp.json.return_value = {
            "latitude": 12.97,
            "longitude": 77.59,
            "timezone": "Asia/Kolkata",
            "current": {"temperature_2m": 28.0},
            "current_units": {"temperature_2m": "°C"},
        }
        with patch("backend.services.weather_service.requests.get", return_value=mock_resp):
            weather = self.client.get("/api/weather?lat=12.97&lon=77.59")
        self.assertEqual(weather.status_code, 200)
        self.assertTrue(weather.get_json()["success"])

        backend_dir = Path(__file__).resolve().parents[1]
        proc = subprocess.run(
            [
                sys.executable,
                "-c",
                "import app; rules = {r.rule for r in app.app.url_map.iter_rules()}; "
                "assert '/api/climate/context' in rules and '/api/weather' in rules",
            ],
            cwd=str(backend_dir),
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(proc.returncode, 0, msg=proc.stderr)


if __name__ == "__main__":
    unittest.main()
