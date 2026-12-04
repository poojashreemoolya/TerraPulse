from flask import current_app

if __package__ and "." in __package__:
    from ..database.db import get_db_connection
else:
    from database.db import get_db_connection


def _db_connection():
    """Resolve the connection from the app's configured database path."""
    return get_db_connection(current_app.config.get("DATABASE"))


def _get_latest_risk_assessment(connection, risk_type):
    """Return the most recent risk assessment for a given risk type, if any."""
    row = connection.execute(
        """
        SELECT ra.id, ra.location_id, l.name AS location_name,
               ra.risk_type, ra.risk_score, ra.risk_level,
               ra.assessment_details, ra.assessed_at
        FROM risk_assessments ra
        LEFT JOIN locations l ON ra.location_id = l.id
        WHERE ra.risk_type = ?
        ORDER BY ra.assessed_at DESC, ra.id DESC
        LIMIT 1
        """,
        (risk_type,),
    ).fetchone()
    return dict(row) if row is not None else None


def get_dashboard_summary():
    """Aggregate flood, heat, and community report summaries from SQLite."""
    connection = _db_connection()

    try:
        counts_row = connection.execute(
            """
            SELECT
                COUNT(*) AS total_reports,
                COALESCE(SUM(CASE WHEN report_type IN ('flood', 'waterlogging') THEN 1 ELSE 0 END), 0) AS flood_and_waterlogging_reports,
                COALESCE(SUM(CASE WHEN report_type = 'flood' THEN 1 ELSE 0 END), 0) AS flood_reports,
                COALESCE(SUM(CASE WHEN report_type = 'waterlogging' THEN 1 ELSE 0 END), 0) AS waterlogging_reports,
                COALESCE(SUM(CASE WHEN report_type = 'heat' THEN 1 ELSE 0 END), 0) AS heat_reports,
                COALESCE(SUM(CASE WHEN report_type IN ('flood', 'waterlogging') AND severity = 'high' THEN 1 ELSE 0 END), 0) AS high_severity_flood_reports,
                COALESCE(SUM(CASE WHEN report_type = 'heat' AND severity = 'high' THEN 1 ELSE 0 END), 0) AS high_severity_heat_reports,
                COALESCE(SUM(CASE WHEN verification_status = 'unverified' THEN 1 ELSE 0 END), 0) AS unverified_reports,
                COALESCE(SUM(CASE WHEN verification_status IN ('community_corroborated', 'verified') THEN 1 ELSE 0 END), 0) AS verified_reports,
                COALESCE(SUM(CASE WHEN verification_status = 'resolved' THEN 1 ELSE 0 END), 0) AS resolved_reports
            FROM community_reports
            """
        ).fetchone()

        latest_flood_risk = _get_latest_risk_assessment(connection, "flood")
        latest_heat_risk = _get_latest_risk_assessment(connection, "heat")

        recent_reports = [
            dict(row)
            for row in connection.execute(
                """
                SELECT cr.*, l.name AS location_name
                FROM community_reports cr
                LEFT JOIN locations l ON cr.location_id = l.id
                ORDER BY cr.created_at DESC, cr.id DESC
                LIMIT 5
                """
            ).fetchall()
        ]

        alerts_count_row = connection.execute(
            "SELECT COUNT(*) AS total_alerts FROM alerts"
        ).fetchone()

        recent_alerts = [
            dict(row)
            for row in connection.execute(
                """
                SELECT a.*, l.name AS location_name
                FROM alerts a
                LEFT JOIN locations l ON a.location_id = l.id
                ORDER BY a.issued_at DESC, a.id DESC
                LIMIT 5
                """
            ).fetchall()
        ]

        return {
            "flood": {
                "total_reports": counts_row["flood_and_waterlogging_reports"],
                "flood_reports": counts_row["flood_reports"],
                "waterlogging_reports": counts_row["waterlogging_reports"],
                "high_severity_reports": counts_row["high_severity_flood_reports"],
                "latest_risk": latest_flood_risk,
            },
            "heat": {
                "total_reports": counts_row["heat_reports"],
                "high_severity_reports": counts_row["high_severity_heat_reports"],
                "latest_risk": latest_heat_risk,
            },
            "community_reports": {
                "total": counts_row["total_reports"],
                "unverified": counts_row["unverified_reports"],
                "verified": counts_row["verified_reports"],
                "resolved": counts_row["resolved_reports"],
            },
            "alerts_count": alerts_count_row["total_alerts"],
            "recent_reports": recent_reports,
            "recent_alerts": recent_alerts,
        }
    finally:
        connection.close()
