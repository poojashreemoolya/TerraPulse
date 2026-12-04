import tempfile
import unittest
from pathlib import Path

from backend.app import create_app
from backend.database.db import get_db_connection, init_db


class ReportsRouteTests(unittest.TestCase):
    def setUp(self):
        self.tmpdir = tempfile.TemporaryDirectory()
        self.test_db = Path(self.tmpdir.name) / "test_terrapulse.db"
        init_db(self.test_db)
        self.app = create_app(
            {
                "TESTING": True,
                "PROPAGATE_EXCEPTIONS": False,
                "DATABASE": str(self.test_db),
                "INIT_DB": False,
                "RATE_LIMIT_PUBLIC_MAX": 50,
                "RATE_LIMIT_PUBLIC_WINDOW_SECONDS": 60,
                # High limit so validation tests are not throttled; the write
                # rate limit itself is exercised in test_post_rate_limiting.
                "RATE_LIMIT_WRITE_MAX": 100,
                "RATE_LIMIT_WRITE_WINDOW_SECONDS": 60,
            }
        )
        self.client = self.app.test_client()

    def tearDown(self):
        self.tmpdir.cleanup()

    def _valid_payload(self, **overrides):
        payload = {
            "report_type": "flood",
            "severity": "high",
            "latitude": 12.8698,
            "longitude": 74.8431,
            "description": "Water rising near the market road",
            "photo_url": "https://example.com/flood.jpg",
        }
        payload.update(overrides)
        return payload

    def test_get_reports_empty_and_filter_validation(self):
        resp = self.client.get("/api/reports")
        self.assertEqual(resp.status_code, 200)
        body = resp.get_json()
        self.assertTrue(body["success"])
        self.assertEqual(body["count"], 0)
        self.assertEqual(body["reports"], [])

        for path in (
            "/api/reports?report_type=earthquake",
            "/api/reports?severity=critical",
            "/api/reports?limit=0",
            "/api/reports?limit=abc",
        ):
            bad = self.client.get(path)
            self.assertEqual(bad.status_code, 400, msg=path)
            self.assertFalse(bad.get_json()["success"])
            self.assertIn("error", bad.get_json())

    def test_post_report_succeeds_anonymously(self):
        resp = self.client.post("/api/reports", json=self._valid_payload())
        self.assertEqual(resp.status_code, 201)
        body = resp.get_json()
        self.assertTrue(body["success"])
        report = body["report"]
        self.assertEqual(report["report_type"], "flood")
        self.assertEqual(report["severity"], "high")
        self.assertEqual(report["latitude"], 12.8698)
        self.assertEqual(report["longitude"], 74.8431)
        self.assertEqual(report["description"], "Water rising near the market road")
        self.assertEqual(report["photo_url"], "https://example.com/flood.jpg")
        self.assertEqual(report["verification_status"], "unverified")
        self.assertIsNone(report["location_name"])

        listing = self.client.get("/api/reports")
        self.assertEqual(listing.get_json()["count"], 1)

    def test_invalid_report_type_and_severity_rejected(self):
        for payload in (
            self._valid_payload(report_type="earthquake"),
            self._valid_payload(report_type=""),
            self._valid_payload(severity="critical"),
            self._valid_payload(severity=None),
        ):
            resp = self.client.post("/api/reports", json=payload)
            self.assertEqual(resp.status_code, 400, msg=str(payload))
            body = resp.get_json()
            self.assertFalse(body["success"])
            self.assertIn("error", body)

        self.assertEqual(self.client.get("/api/reports").get_json()["count"], 0)

    def test_invalid_coordinates_rejected(self):
        for payload in (
            self._valid_payload(latitude=None),
            self._valid_payload(longitude=""),
            self._valid_payload(latitude="abc"),
            self._valid_payload(latitude="nan"),
            self._valid_payload(latitude="inf"),
            self._valid_payload(latitude=91),
            self._valid_payload(longitude=181),
            self._valid_payload(longitude=-181),
        ):
            resp = self.client.post("/api/reports", json=payload)
            self.assertEqual(resp.status_code, 400, msg=str(payload))
            self.assertFalse(resp.get_json()["success"])

        self.assertEqual(self.client.get("/api/reports").get_json()["count"], 0)

    def test_invalid_location_id_rejected_without_leaking_sql(self):
        non_integer = self.client.post(
            "/api/reports", json=self._valid_payload(location_id="abc")
        )
        self.assertEqual(non_integer.status_code, 400)
        self.assertFalse(non_integer.get_json()["success"])

        missing_location = self.client.post(
            "/api/reports", json=self._valid_payload(location_id=9999)
        )
        self.assertEqual(missing_location.status_code, 400)
        error_text = missing_location.get_json()["error"].lower()
        self.assertIn("location", error_text)
        self.assertNotIn("foreign key", error_text)
        self.assertNotIn("sqlite", error_text)
        self.assertNotIn("insert into", error_text)

        self.assertEqual(self.client.get("/api/reports").get_json()["count"], 0)

    def test_description_is_sanitized_and_length_limited(self):
        resp = self.client.post(
            "/api/reports",
            json=self._valid_payload(description="  Damp\x00 smell\x1b near drains  "),
        )
        self.assertEqual(resp.status_code, 201)
        stored = resp.get_json()["report"]["description"]
        self.assertEqual(stored, "Damp smell near drains")
        self.assertNotIn("\x00", stored)
        self.assertNotIn("\x1b", stored)

        too_long = self.client.post(
            "/api/reports", json=self._valid_payload(description="a" * 1001)
        )
        self.assertEqual(too_long.status_code, 400)
        self.assertFalse(too_long.get_json()["success"])

        blank = self.client.post(
            "/api/reports", json=self._valid_payload(description="   ")
        )
        self.assertEqual(blank.status_code, 201)
        self.assertIsNone(blank.get_json()["report"]["description"])

    def test_unsafe_photo_urls_rejected(self):
        for unsafe in (
            "javascript:alert(1)",
            "data:image/png;base64,AAAA",
            "ftp://example.com/photo.jpg",
            "//example.com/photo.jpg",
            "not a url",
            "https://example.com/" + "a" * 500,
        ):
            resp = self.client.post(
                "/api/reports", json=self._valid_payload(photo_url=unsafe)
            )
            self.assertEqual(resp.status_code, 400, msg=unsafe)
            self.assertFalse(resp.get_json()["success"])

        accepted = self.client.post(
            "/api/reports",
            json=self._valid_payload(photo_url="http://example.com/photo.jpg"),
        )
        self.assertEqual(accepted.status_code, 201)
        self.assertEqual(
            accepted.get_json()["report"]["photo_url"],
            "http://example.com/photo.jpg",
        )

        empty_url = self.client.post(
            "/api/reports", json=self._valid_payload(photo_url="")
        )
        self.assertEqual(empty_url.status_code, 201)
        self.assertIsNone(empty_url.get_json()["report"]["photo_url"])

    def test_post_rate_limiting(self):
        rl_app = create_app(
            {
                "TESTING": True,
                "PROPAGATE_EXCEPTIONS": False,
                "DATABASE": str(self.test_db),
                "INIT_DB": False,
                "RATE_LIMIT_WRITE_MAX": 2,
                "RATE_LIMIT_WRITE_WINDOW_SECONDS": 60,
            }
        )
        rl_client = rl_app.test_client()

        self.assertEqual(
            rl_client.post("/api/reports", json=self._valid_payload()).status_code,
            201,
        )
        self.assertEqual(
            rl_client.post("/api/reports", json=self._valid_payload()).status_code,
            201,
        )
        limited = rl_client.post("/api/reports", json=self._valid_payload())
        self.assertEqual(limited.status_code, 429)
        self.assertIn("Retry-After", limited.headers)
        self.assertEqual(limited.headers.get("X-RateLimit-Remaining"), "0")
        self.assertFalse(limited.get_json()["success"])

        # GET on a separate endpoint keeps its own public bucket
        self.assertEqual(rl_client.get("/api/reports").status_code, 200)


    def test_boolean_coordinates_rejected(self):
        for payload in (
            self._valid_payload(latitude=True),
            self._valid_payload(longitude=True),
            self._valid_payload(latitude=False),
            self._valid_payload(longitude=False),
        ):
            resp = self.client.post("/api/reports", json=payload)
            self.assertEqual(resp.status_code, 400, msg=str(payload))
            body = resp.get_json()
            self.assertFalse(body["success"])
            self.assertIn("error", body)

        self.assertEqual(self.client.get("/api/reports").get_json()["count"], 0)

        integer_coords = self.client.post(
            "/api/reports",
            json=self._valid_payload(latitude=12, longitude=74),
        )
        self.assertEqual(integer_coords.status_code, 201)
        self.assertEqual(integer_coords.get_json()["report"]["latitude"], 12.0)

        float_coords = self.client.post(
            "/api/reports",
            json=self._valid_payload(latitude=-33.86882, longitude=151.20929),
        )
        self.assertEqual(float_coords.status_code, 201)
        self.assertEqual(
            float_coords.get_json()["report"]["longitude"], 151.20929
        )

        for payload in (
            self._valid_payload(latitude=91),
            self._valid_payload(longitude=-181),
        ):
            resp = self.client.post("/api/reports", json=payload)
            self.assertEqual(resp.status_code, 400, msg=str(payload))
            self.assertFalse(resp.get_json()["success"])

    def test_report_pagination_defaults_and_caps(self):
        connection = get_db_connection(self.test_db)
        try:
            connection.executemany(
                "INSERT INTO community_reports "
                "(report_type, latitude, longitude, severity, description) "
                "VALUES (?, ?, ?, ?, ?)",
                [
                    (
                        "flood" if index % 2 == 0 else "waterlogging",
                        12.8,
                        74.8,
                        "low",
                        f"report {index}",
                    )
                    for index in range(250)
                ],
            )
            connection.commit()
        finally:
            connection.close()

        default_page = self.client.get("/api/reports").get_json()
        self.assertEqual(default_page["count"], 50)
        default_ids = [row["id"] for row in default_page["reports"]]
        self.assertEqual(default_ids, sorted(default_ids, reverse=True))

        at_max = self.client.get("/api/reports?limit=200").get_json()
        self.assertEqual(at_max["count"], 200)

        over_max = self.client.get("/api/reports?limit=201").get_json()
        self.assertEqual(over_max["count"], 200)

        huge = self.client.get("/api/reports?limit=1000000").get_json()
        self.assertEqual(huge["count"], 200)

        for path in (
            "/api/reports?limit=0",
            "/api/reports?limit=-5",
            "/api/reports?limit=abc",
            "/api/reports?limit=2.5",
            "/api/reports?limit=true",
        ):
            resp = self.client.get(path)
            self.assertEqual(resp.status_code, 400, msg=path)
            self.assertFalse(resp.get_json()["success"])

        filtered = self.client.get(
            "/api/reports?report_type=waterlogging&limit=25"
        ).get_json()
        self.assertEqual(filtered["count"], 25)
        for row in filtered["reports"]:
            self.assertEqual(row["report_type"], "waterlogging")


if __name__ == "__main__":
    unittest.main()
