import tempfile
import unittest
from pathlib import Path

from backend.app import create_app
from backend.database.db import init_db


class ClientIdentityRateLimitTests(unittest.TestCase):
    def setUp(self):
        self.tmpdir = tempfile.TemporaryDirectory()
        self.test_db = Path(self.tmpdir.name) / "test_terrapulse.db"
        init_db(self.test_db)

    def tearDown(self):
        self.tmpdir.cleanup()

    def _app(self, **overrides):
        config = {
            "TESTING": True,
            "PROPAGATE_EXCEPTIONS": False,
            "DATABASE": str(self.test_db),
            "INIT_DB": False,
            "RATE_LIMIT_PUBLIC_MAX": 2,
            "RATE_LIMIT_PUBLIC_WINDOW_SECONDS": 60,
        }
        config.update(overrides)
        return create_app(config)

    def test_forwarded_for_ignored_by_default(self):
        client = self._app().test_client()

        first = client.get("/api/health", headers={"X-Forwarded-For": "203.0.113.1"})
        second = client.get("/api/health", headers={"X-Forwarded-For": "203.0.113.2"})
        limited = client.get("/api/health", headers={"X-Forwarded-For": "203.0.113.3"})

        self.assertEqual(first.status_code, 200)
        self.assertEqual(second.status_code, 200)
        self.assertEqual(limited.status_code, 429)
        self.assertIn("Retry-After", limited.headers)

    def test_different_remote_addr_values_are_distinct_identities(self):
        client = self._app(RATE_LIMIT_PUBLIC_MAX=1).test_client()

        first = client.get(
            "/api/health", environ_overrides={"REMOTE_ADDR": "10.0.0.1"}
        )
        second = client.get(
            "/api/health", environ_overrides={"REMOTE_ADDR": "10.0.0.2"}
        )
        repeat = client.get(
            "/api/health", environ_overrides={"REMOTE_ADDR": "10.0.0.1"}
        )

        self.assertEqual(first.status_code, 200)
        self.assertEqual(second.status_code, 200)
        self.assertEqual(repeat.status_code, 429)

    def test_forwarded_for_used_only_when_proxy_trusted(self):
        client = self._app(
            TRUST_PROXY_HEADERS=True, RATE_LIMIT_PUBLIC_MAX=1
        ).test_client()

        first = client.get("/api/health", headers={"X-Forwarded-For": "203.0.113.1"})
        second = client.get("/api/health", headers={"X-Forwarded-For": "203.0.113.2"})
        repeat = client.get("/api/health", headers={"X-Forwarded-For": "203.0.113.1"})

        self.assertEqual(first.status_code, 200)
        self.assertEqual(second.status_code, 200)
        self.assertEqual(repeat.status_code, 429)

    def test_trusted_proxy_uses_last_forwarded_entry(self):
        client = self._app(
            TRUST_PROXY_HEADERS=True, RATE_LIMIT_PUBLIC_MAX=1
        ).test_client()

        # Client-supplied leading entries change; the proxy-appended last entry does not.
        first = client.get(
            "/api/health", headers={"X-Forwarded-For": "198.51.100.7, 203.0.113.9"}
        )
        repeat = client.get(
            "/api/health", headers={"X-Forwarded-For": "198.51.100.8, 203.0.113.9"}
        )
        other = client.get(
            "/api/health", headers={"X-Forwarded-For": "198.51.100.7, 203.0.113.10"}
        )

        self.assertEqual(first.status_code, 200)
        self.assertEqual(repeat.status_code, 429)
        self.assertEqual(other.status_code, 200)

    def test_write_scope_identity_also_ignores_forwarded_headers(self):
        client = self._app(
            RATE_LIMIT_WRITE_MAX=1,
            RATE_LIMIT_WRITE_WINDOW_SECONDS=60,
        ).test_client()

        payload = {
            "report_type": "flood",
            "severity": "low",
            "latitude": 12.9,
            "longitude": 74.8,
        }

        first = client.post(
            "/api/reports",
            json=payload,
            headers={"X-Forwarded-For": "203.0.113.1"},
        )
        limited = client.post(
            "/api/reports",
            json=payload,
            headers={"X-Forwarded-For": "203.0.113.2"},
        )

        self.assertEqual(first.status_code, 201)
        self.assertEqual(limited.status_code, 429)
        self.assertIn("Retry-After", limited.headers)


if __name__ == "__main__":
    unittest.main()
