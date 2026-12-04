import sqlite3
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

from flask import jsonify
import requests

from backend.app import create_app
from backend.database.db import DATABASE_PATH, get_db_connection, init_db
from backend.services.security import (
    parse_cors_origins,
    rate_limit,
    require_auth,
    sanitize_text,
    validate_coordinates,
    validate_enum,
    validate_http_url,
)


class Phase1AndSecurityTests(unittest.TestCase):
    def setUp(self):
        self.tmpdir = tempfile.TemporaryDirectory()
        self.test_db = Path(self.tmpdir.name) / "test_terrapulse.db"
        self.app = create_app(
            {
                "TESTING": True,
                "PROPAGATE_EXCEPTIONS": False,
                "DATABASE": str(self.test_db),
                "CORS_ORIGINS": ["http://localhost:5173"],
                "REPORT_TOKEN": "test-reporter-secret",
                "ADMIN_TOKEN": "test-admin-secret",
                "RATE_LIMIT_PUBLIC_MAX": 50,
                "RATE_LIMIT_PUBLIC_WINDOW_SECONDS": 60,
                "RATE_LIMIT_WRITE_MAX": 2,
                "RATE_LIMIT_WRITE_WINDOW_SECONDS": 60,
            }
        )

        @self.app.route("/api/_test/report", methods=["POST"])
        @rate_limit(scope="write")
        @require_auth(roles={"reporter", "admin"})
        def _test_report():
            return jsonify({"success": True, "ok": True}), 201

        @self.app.route("/api/_test/admin", methods=["POST"])
        @require_auth(roles={"admin"})
        def _test_admin():
            return jsonify({"success": True, "admin": True}), 200

        @self.app.route("/api/_test/crash", methods=["GET"])
        def _test_crash():
            raise RuntimeError(f"Secret path leak {self.test_db}")

        self.client = self.app.test_client()

    def tearDown(self):
        self.tmpdir.cleanup()

    def test_home_and_health_endpoints(self):
        home_resp = self.client.get("/")
        self.assertEqual(home_resp.status_code, 200)
        self.assertEqual(
            home_resp.get_json(),
            {
                "project": "TerraPulse",
                "message": "Hyperlocal Climate Risk Intelligence Platform",
                "status": "running",
            },
        )

        health_resp = self.client.get("/api/health")
        self.assertEqual(health_resp.status_code, 200)
        self.assertEqual(
            health_resp.get_json(),
            {
                "success": True,
                "status": "running",
                "message": "TerraPulse backend is running!",
            },
        )
        self.assertEqual(health_resp.headers.get("X-Content-Type-Options"), "nosniff")
        self.assertEqual(health_resp.headers.get("X-Frame-Options"), "DENY")

    def test_weather_endpoint_valid_invalid_and_upstream_failure(self):
        mock_resp = Mock()
        mock_resp.raise_for_status.return_value = None
        mock_resp.json.return_value = {
            "latitude": 12.97,
            "longitude": 77.59,
            "timezone": "Asia/Kolkata",
            "current": {"temperature_2m": 29.5},
            "current_units": {"temperature_2m": "°C"},
        }
        with patch("backend.services.weather_service.requests.get", return_value=mock_resp):
            ok_resp = self.client.get("/api/weather?lat=12.97&lon=77.59")
        self.assertEqual(ok_resp.status_code, 200)
        self.assertTrue(ok_resp.get_json()["success"])

        for bad_query in [
            "/api/weather",
            "/api/weather?lat=abc&lon=77.59",
            "/api/weather?lat=95&lon=77.59",
            "/api/weather?lat=12.97&lon=181",
            "/api/weather?lat=nan&lon=77.59",
            "/api/weather?lat=inf&lon=77.59",
            "/api/weather?lat=12.97;DROP%20TABLE%20locations&lon=77.59",
        ]:
            bad_resp = self.client.get(bad_query)
            self.assertEqual(bad_resp.status_code, 400, msg=bad_query)
            self.assertFalse(bad_resp.get_json()["success"])

        with patch(
            "backend.services.weather_service.requests.get",
            side_effect=requests.RequestException("https://internal.secret.host/fail"),
        ):
            err_resp = self.client.get("/api/weather?lat=12.97&lon=77.59")
        self.assertEqual(err_resp.status_code, 502)
        payload = err_resp.get_json()
        self.assertFalse(payload["success"])
        self.assertNotIn("internal.secret.host", payload["error"])

    def test_sqlite_initialization_indexes_fk_and_preservation(self):
        self.assertEqual(DATABASE_PATH.name, "terrapulse.db")

        conn = get_db_connection(self.test_db)
        try:
            self.assertEqual(conn.execute("PRAGMA foreign_keys").fetchone()[0], 1)
            self.assertEqual(conn.execute("PRAGMA busy_timeout").fetchone()[0], 10000)
            self.assertEqual(conn.execute("PRAGMA journal_mode").fetchone()[0].lower(), "wal")

            tables = sorted(
                r[0]
                for r in conn.execute(
                    "SELECT name FROM sqlite_master WHERE type='table' AND name != 'sqlite_sequence'"
                ).fetchall()
            )
            self.assertEqual(
                tables,
                ["alerts", "community_reports", "locations", "risk_assessments"],
            )

            indexes = sorted(
                r[0]
                for r in conn.execute(
                    "SELECT name FROM sqlite_master WHERE type='index' AND name NOT LIKE 'sqlite_autoindex_%'"
                ).fetchall()
            )
            self.assertEqual(
                indexes,
                sorted(
                    [
                        "idx_risk_assessments_location_assessed",
                        "idx_community_reports_location_created",
                        "idx_community_reports_verification",
                        "idx_alerts_location_expiry",
                    ]
                ),
            )

            conn.execute(
                "INSERT INTO locations (name, latitude, longitude) VALUES (?, ?, ?)",
                ("Ward 1", 12.97, 77.59),
            )
            conn.commit()

            with self.assertRaises(sqlite3.IntegrityError):
                conn.execute(
                    "INSERT INTO risk_assessments (location_id, risk_type, risk_score, risk_level) "
                    "VALUES (?, ?, ?, ?)",
                    (9999, "heat", 55.0, "high"),
                )
        finally:
            conn.close()

        # Re-running init_db must preserve existing records
        init_db(self.test_db)
        conn2 = get_db_connection(self.test_db)
        try:
            rows = conn2.execute("SELECT name FROM locations").fetchall()
            self.assertEqual(len(rows), 1)
            self.assertEqual(rows[0]["name"], "Ward 1")
        finally:
            conn2.close()

    def test_cors_and_production_headers(self):
        allowed = self.client.get("/api/health", headers={"Origin": "http://localhost:5173"})
        self.assertEqual(allowed.headers.get("Access-Control-Allow-Origin"), "http://localhost:5173")

        disallowed = self.client.get("/api/health", headers={"Origin": "https://evil.example"})
        self.assertIsNone(disallowed.headers.get("Access-Control-Allow-Origin"))

        prod_origins = parse_cors_origins("*, https://app.terrapulse.org", app_env="production")
        self.assertEqual(prod_origins, ["https://app.terrapulse.org"])

        prod_app = create_app(
            {
                "TESTING": True,
                "INIT_DB": False,
                "APP_ENV": "production",
                "CORS_ORIGINS": ["https://app.terrapulse.org"],
            }
        )
        prod_resp = prod_app.test_client().get("/api/health")
        self.assertIn("Strict-Transport-Security", prod_resp.headers)

    def test_auth_authorization_and_rate_limiting(self):
        # Missing token -> 401
        r_missing = self.client.post("/api/_test/report", json={})
        self.assertEqual(r_missing.status_code, 401)

        # Wrong token -> 401
        r_bad = self.client.post(
            "/api/_test/report",
            headers={"Authorization": "Bearer wrong-token"},
            json={},
        )
        self.assertEqual(r_bad.status_code, 401)

        # Reporter token forbidden on admin endpoint -> 403
        r_forbidden = self.client.post(
            "/api/_test/admin",
            headers={"Authorization": "Bearer test-reporter-secret"},
            json={},
        )
        self.assertEqual(r_forbidden.status_code, 403)

        # Admin token allowed on admin endpoint -> 200
        r_admin = self.client.post(
            "/api/_test/admin",
            headers={"X-API-Key": "test-admin-secret"},
            json={},
        )
        self.assertEqual(r_admin.status_code, 200)

        # Write rate limit max is 2 -> reset bucket, then 3rd call returns 429
        self.app.extensions["rate_limiter"].clear()
        headers = {"Authorization": "Bearer test-reporter-secret"}
        self.assertEqual(self.client.post("/api/_test/report", headers=headers, json={}).status_code, 201)
        self.assertEqual(self.client.post("/api/_test/report", headers=headers, json={}).status_code, 201)
        r_limited = self.client.post("/api/_test/report", headers=headers, json={})
        self.assertEqual(r_limited.status_code, 429)
        self.assertIn("Retry-After", r_limited.headers)

        # Brute-force protection: repeated unauthorized calls also hit 429
        self.app.extensions["rate_limiter"].clear()
        self.assertEqual(self.client.post("/api/_test/report", json={}).status_code, 401)
        self.assertEqual(self.client.post("/api/_test/report", json={}).status_code, 401)
        self.assertEqual(self.client.post("/api/_test/report", json={}).status_code, 429)

        # Public endpoint rate limiting on /api/weather
        rl_app = create_app(
            {
                "TESTING": True,
                "INIT_DB": False,
                "RATE_LIMIT_PUBLIC_MAX": 2,
                "RATE_LIMIT_PUBLIC_WINDOW_SECONDS": 60,
            }
        )
        rl_client = rl_app.test_client()
        self.assertEqual(rl_client.get("/api/weather").status_code, 400)
        self.assertEqual(rl_client.get("/api/weather").status_code, 400)
        self.assertEqual(rl_client.get("/api/weather").status_code, 429)

    def test_error_handlers_do_not_leak_internals(self):
        r_404 = self.client.get("/api/does-not-exist")
        self.assertEqual(r_404.status_code, 404)
        self.assertEqual(r_404.get_json(), {"success": False, "error": "Resource not found."})

        r_500 = self.client.get("/api/_test/crash")
        self.assertEqual(r_500.status_code, 500)
        body = r_500.get_json()
        self.assertEqual(body, {"success": False, "error": "Internal server error."})
        self.assertNotIn("Traceback", r_500.get_data(as_text=True))
        self.assertNotIn("test_terrapulse.db", r_500.get_data(as_text=True))

    def test_input_sanitization_helpers(self):
        self.assertEqual(sanitize_text("  hello\x00world\x1b  ", max_length=50), "helloworld")
        with self.assertRaises(ValueError):
            sanitize_text("a" * 20, max_length=10)
        self.assertEqual(validate_enum(" Flood ", {"heat", "waterlogging", "flood"}), "flood")
        with self.assertRaises(ValueError):
            validate_enum("earthquake", {"heat", "waterlogging", "flood"})
        self.assertEqual(validate_http_url("https://example.com/img.png"), "https://example.com/img.png")
        with self.assertRaises(ValueError):
            validate_http_url("javascript:alert(1)")
        lat, lon, err = validate_coordinates("12.9", "77.6")
        self.assertIsNone(err)
        self.assertEqual((lat, lon), (12.9, 77.6))

    def test_startup_from_backend_directory(self):
        backend_dir = Path(__file__).resolve().parents[1]
        proc = subprocess.run(
            [sys.executable, "-c", "import app; c = app.app.test_client(); assert c.get('/api/health').status_code == 200"],
            cwd=str(backend_dir),
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(proc.returncode, 0, msg=proc.stderr)


if __name__ == "__main__":
    unittest.main()
