import unittest
from unittest.mock import Mock, patch

import requests

from backend.app import create_app
from backend.services.air_quality_service import clear_air_quality_cache


class AirQualityRouteTests(unittest.TestCase):
    def setUp(self):
        clear_air_quality_cache()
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
        clear_air_quality_cache()

    def test_success_structure(self):
        payload = {
            "success": True,
            "cached": False,
            "location": {"latitude": 28.6, "longitude": 77.2, "timezone": "Asia/Kolkata"},
            "current_air_quality": {"time": "2026-12-04T22:30", "us_aqi": 203, "pm2_5": 209.1},
            "units": {"us_aqi": "USAQI", "pm2_5": "μg/m³"},
            "last_updated": "2026-12-04T22:30",
            "metadata": {"source": "Open-Meteo Air Quality API", "missing_variables": []},
        }
        with patch("backend.services.air_quality_service.get_current_air_quality", return_value=payload):
            resp = self.client.get("/api/air-quality?lat=28.6139&lon=77.209")

        self.assertEqual(resp.status_code, 200)
        body = resp.get_json()
        self.assertTrue(body["success"])
        for key in ("location", "current_air_quality", "units", "last_updated", "metadata"):
            self.assertIn(key, body)

    def test_invalid_coordinates(self):
        for path in [
            "/api/air-quality",
            "/api/air-quality?lat=28.61",
            "/api/air-quality?lon=77.21",
            "/api/air-quality?lat=abc&lon=77.21",
            "/api/air-quality?lat=91&lon=77.21",
            "/api/air-quality?lat=28.61&lon=181",
        ]:
            resp = self.client.get(path)
            self.assertEqual(resp.status_code, 400, msg=path)
            self.assertFalse(resp.get_json()["success"])

    def test_upstream_failure(self):
        with patch(
            "backend.services.air_quality_service.requests.get",
            side_effect=requests.RequestException("secret"),
        ):
            resp = self.client.get("/api/air-quality?lat=28.6139&lon=77.209")
        self.assertEqual(resp.status_code, 502)
        self.assertFalse(resp.get_json()["success"])

    def test_rate_limiting(self):
        rl_app = create_app(
            {
                "TESTING": True,
                "INIT_DB": False,
                "RATE_LIMIT_PUBLIC_MAX": 2,
                "RATE_LIMIT_PUBLIC_WINDOW_SECONDS": 60,
            }
        )
        rl_client = rl_app.test_client()
        payload = {"success": True, "cached": False, "location": {}, "current_air_quality": {}, "units": {}, "last_updated": None, "metadata": {}}
        with patch("backend.services.air_quality_service.get_current_air_quality", return_value=payload):
            self.assertEqual(rl_client.get("/api/air-quality?lat=28.61&lon=77.21").status_code, 200)
            self.assertEqual(rl_client.get("/api/air-quality?lat=28.61&lon=77.21").status_code, 200)
            r3 = rl_client.get("/api/air-quality?lat=28.61&lon=77.21")
        self.assertEqual(r3.status_code, 429)

    def test_backend_dir_import(self):
        import subprocess
        import sys
        from pathlib import Path

        backend_dir = Path(__file__).resolve().parents[1]
        proc = subprocess.run(
            [
                sys.executable,
                "-c",
                "import app; rules = {r.rule for r in app.app.url_map.iter_rules()}; "
                "assert '/api/air-quality' in rules",
            ],
            cwd=str(backend_dir),
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(proc.returncode, 0, msg=proc.stderr)


if __name__ == "__main__":
    unittest.main()
