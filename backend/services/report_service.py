import sqlite3
from database.db import get_db_connection

VALID_REPORT_TYPES = ("heat", "waterlogging", "flood")
VALID_SEVERITIES = ("low", "medium", "high")


def _row_to_dict(row):
    """Convert a SQLite row object into a plain dictionary."""
    return dict(row) if row is not None else None


def _parse_coordinate(value, name, min_val, max_val):
    """Validate and parse a geographic coordinate."""
    if value is None or isinstance(value, bool):
        raise ValueError(f"{name} is required.")
    try:
        parsed = float(value)
    except (TypeError, ValueError) as error:
        raise ValueError(f"{name} must be a valid number.") from error

    if not (min_val <= parsed <= max_val):
        raise ValueError(f"{name} must be between {min_val} and {max_val}.")
    return parsed


def _parse_optional_location_id(value):
    """Validate an optional location_id integer."""
    if value is None or value == "":
        return None
    if isinstance(value, bool):
        raise ValueError("location_id must be an integer.")
    try:
        return int(value)
    except (TypeError, ValueError) as error:
        raise ValueError("location_id must be a valid integer.") from error


def _clean_optional_text(value):
    """Normalize optional string fields, returning None when blank."""
    if value is None:
        return None
    text = str(value).strip()
    return text if text else None


def validate_report_payload(data):
    """Validate incoming report payload against schema.sql constraints."""
    if not isinstance(data, dict):
        raise ValueError("Request body must be a JSON object.")

    report_type = str(data.get("report_type", "")).strip().lower()
    if report_type not in VALID_REPORT_TYPES:
        allowed = ", ".join(VALID_REPORT_TYPES)
        raise ValueError(f"report_type must be one of: {allowed}.")

    severity = str(data.get("severity", "")).strip().lower()
    if severity not in VALID_SEVERITIES:
        allowed = ", ".join(VALID_SEVERITIES)
        raise ValueError(f"severity must be one of: {allowed}.")

    latitude = _parse_coordinate(data.get("latitude"), "latitude", -90, 90)
    longitude = _parse_coordinate(data.get("longitude"), "longitude", -180, 180)
    location_id = _parse_optional_location_id(data.get("location_id"))
    description = _clean_optional_text(data.get("description"))
    photo_url = _clean_optional_text(data.get("photo_url"))

    return {
        "location_id": location_id,
        "report_type": report_type,
        "latitude": latitude,
        "longitude": longitude,
        "severity": severity,
        "description": description,
        "photo_url": photo_url,
    }


def create_report(data):
    """Validate and insert a new community report into SQLite."""
    cleaned = validate_report_payload(data)
    connection = get_db_connection()

    try:
        cursor = connection.execute(
            """
            INSERT INTO community_reports (
                location_id,
                report_type,
                latitude,
                longitude,
                severity,
                description,
                photo_url
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                cleaned["location_id"],
                cleaned["report_type"],
                cleaned["latitude"],
                cleaned["longitude"],
                cleaned["severity"],
                cleaned["description"],
                cleaned["photo_url"],
            ),
        )
        connection.commit()

        row = connection.execute(
            """
            SELECT cr.*, l.name AS location_name
            FROM community_reports cr
            LEFT JOIN locations l ON cr.location_id = l.id
            WHERE cr.id = ?
            """,
            (cursor.lastrowid,),
        ).fetchone()
        return _row_to_dict(row)
    except sqlite3.IntegrityError as error:
        raise ValueError("Invalid location_id: referenced location does not exist.") from error
    finally:
        connection.close()


def get_reports(report_type=None, severity=None, limit=None):
    """Fetch community reports ordered from newest to oldest."""
    conditions = []
    params = []

    if report_type:
        normalized_type = report_type.strip().lower()
        if normalized_type not in VALID_REPORT_TYPES:
            allowed = ", ".join(VALID_REPORT_TYPES)
            raise ValueError(f"report_type filter must be one of: {allowed}.")
        conditions.append("cr.report_type = ?")
        params.append(normalized_type)

    if severity:
        normalized_severity = severity.strip().lower()
        if normalized_severity not in VALID_SEVERITIES:
            allowed = ", ".join(VALID_SEVERITIES)
            raise ValueError(f"severity filter must be one of: {allowed}.")
        conditions.append("cr.severity = ?")
        params.append(normalized_severity)

    where_clause = f"WHERE {' AND '.join(conditions)}" if conditions else ""
    limit_clause = ""

    if limit is not None:
        try:
            parsed_limit = int(limit)
        except (TypeError, ValueError) as error:
            raise ValueError("limit must be a positive integer.") from error
        if parsed_limit <= 0:
            raise ValueError("limit must be greater than 0.")
        limit_clause = "LIMIT ?"
        params.append(parsed_limit)

    query = f"""
        SELECT cr.*, l.name AS location_name
        FROM community_reports cr
        LEFT JOIN locations l ON cr.location_id = l.id
        {where_clause}
        ORDER BY cr.created_at DESC, cr.id DESC
        {limit_clause}
    """

    connection = get_db_connection()
    try:
        rows = connection.execute(query, params).fetchall()
        return [_row_to_dict(row) for row in rows]
    finally:
        connection.close()
