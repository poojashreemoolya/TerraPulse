import tempfile
import unittest
from pathlib import Path

from backend.app import create_app
from backend.database.db import get_db_connection, init_db


class DashboardRouteTests(unittest.TestCase):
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
            }
        )
        self.client = self.app.test_client()

    def tearDown(self):
        self.tmpdir.cleanup()

    def _execute(self, statements):
        connection = get_db_connection(self.test_db)
        try:
            cursor = connection.cursor()
            for statement in statements:
                cursor.execute(statement[0], statement[1])
            connection.commit()
        finally:
            connection.close()

    def _table_counts(self):
        connection = get_db_connection(self.test_db)
        try:
            return {
                table: connection.execute(
                    f"SELECT COUNT(*) AS c FROM {table}"
                ).fetchone()["c"]
                for table in (
                    "locations",
                    "community_reports",
                    "risk_assessments",
                    "alerts",
                )
            }
        finally:
            connection.close()

    def test_dashboard_without_reports_or_assessments(self):
        resp = self.client.get("/api/dashboard")
        self.assertEqual(resp.status_code, 200)
        body = resp.get_json()
        self.assertTrue(body["success"])
        summary = body["summary"]

        self.assertIsNone(summary["flood"]["latest_risk"])
        self.assertIsNone(summary["heat"]["latest_risk"])
        self.assertEqual(summary["flood"]["total_reports"], 0)
        self.assertEqual(summary["heat"]["total_reports"], 0)
        self.assertEqual(summary["community_reports"]["total"], 0)
        self.assertEqual(summary["alerts_count"], 0)
        self.assertEqual(summary["recent_reports"], [])
        self.assertEqual(summary["recent_alerts"], [])

    def test_dashboard_aggregates_existing_data(self):
        self._execute(
            [
                (
                    "INSERT INTO locations (name, latitude, longitude) VALUES (?, ?, ?)",
                    ("Kadri", 12.8698, 74.8431),
                ),
                (
                    "INSERT INTO community_reports "
                    "(location_id, report_type, latitude, longitude, severity, description) "
                    "VALUES (1, 'flood', 12.8698, 74.8431, 'high', 'Flooded underpass')",
                    (),
                ),
                (
                    "INSERT INTO community_reports "
                    "(location_id, report_type, latitude, longitude, severity) "
                    "VALUES (1, 'waterlogging', 12.87, 74.84, 'medium')",
                    (),
                ),
                (
                    "INSERT INTO community_reports "
                    "(location_id, report_type, latitude, longitude, severity) "
                    "VALUES (1, 'heat', 12.87, 74.84, 'high')",
                    (),
                ),
                (
                    "INSERT INTO risk_assessments "
                    "(location_id, risk_type, risk_score, risk_level, assessment_details) "
                    "VALUES (1, 'flood', 62.0, 'high', 'Monsoon runoff')",
                    (),
                ),
                (
                    "INSERT INTO risk_assessments "
                    "(location_id, risk_type, risk_score, risk_level) "
                    "VALUES (1, 'heat', 48.0, 'moderate')",
                    (),
                ),
                (
                    "INSERT INTO alerts (location_id, alert_type, title, message, severity) "
                    "VALUES (1, 'flood', 'Heavy rain', 'Avoid low-lying roads.', 'high')",
                    (),
                ),
            ]
        )

        summary = self.client.get("/api/dashboard").get_json()["summary"]

        self.assertEqual(summary["flood"]["total_reports"], 2)
        self.assertEqual(summary["flood"]["flood_reports"], 1)
        self.assertEqual(summary["flood"]["waterlogging_reports"], 1)
        self.assertEqual(summary["flood"]["high_severity_reports"], 1)
        self.assertEqual(summary["heat"]["total_reports"], 1)
        self.assertEqual(summary["heat"]["high_severity_reports"], 1)
        self.assertEqual(summary["community_reports"]["total"], 3)
        self.assertEqual(summary["community_reports"]["unverified"], 3)
        self.assertEqual(summary["community_reports"]["verified"], 0)
        self.assertEqual(summary["community_reports"]["resolved"], 0)
        self.assertEqual(summary["alerts_count"], 1)

        latest_flood = summary["flood"]["latest_risk"]
        self.assertEqual(latest_flood["risk_type"], "flood")
        self.assertEqual(latest_flood["risk_score"], 62.0)
        self.assertEqual(latest_flood["risk_level"], "high")
        self.assertEqual(latest_flood["location_name"], "Kadri")

        latest_heat = summary["heat"]["latest_risk"]
        self.assertEqual(latest_heat["risk_type"], "heat")
        self.assertEqual(latest_heat["risk_score"], 48.0)

        self.assertEqual(len(summary["recent_reports"]), 3)
        self.assertEqual(len(summary["recent_alerts"]), 1)
        self.assertEqual(summary["recent_alerts"][0]["location_name"], "Kadri")

    def test_dashboard_is_read_only(self):
        self._execute(
            [
                (
                    "INSERT INTO locations (name, latitude, longitude) VALUES (?, ?, ?)",
                    ("Kadri", 12.8698, 74.8431),
                ),
                (
                    "INSERT INTO community_reports "
                    "(location_id, report_type, latitude, longitude, severity) "
                    "VALUES (1, 'flood', 12.8698, 74.8431, 'high')",
                    (),
                ),
            ]
        )

        before = self._table_counts()
        first = self.client.get("/api/dashboard")
        second = self.client.get("/api/dashboard")
        after = self._table_counts()

        self.assertEqual(first.status_code, 200)
        self.assertEqual(second.status_code, 200)
        self.assertEqual(before, after)
        self.assertEqual(before["community_reports"], 1)
        self.assertEqual(before["risk_assessments"], 0)
        self.assertIsNone(second.get_json()["summary"]["heat"]["latest_risk"])

    def test_dashboard_rate_limiting(self):
        rl_app = create_app(
            {
                "TESTING": True,
                "PROPAGATE_EXCEPTIONS": False,
                "DATABASE": str(self.test_db),
                "INIT_DB": False,
                "RATE_LIMIT_PUBLIC_MAX": 2,
                "RATE_LIMIT_PUBLIC_WINDOW_SECONDS": 60,
            }
        )
        rl_client = rl_app.test_client()

        self.assertEqual(rl_client.get("/api/dashboard").status_code, 200)
        self.assertEqual(rl_client.get("/api/dashboard").status_code, 200)
        limited = rl_client.get("/api/dashboard")
        self.assertEqual(limited.status_code, 429)
        self.assertIn("Retry-After", limited.headers)
        self.assertFalse(limited.get_json()["success"])


if __name__ == "__main__":
    unittest.main()
