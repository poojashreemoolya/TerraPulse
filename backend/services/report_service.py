import sqlite3

from flask import current_app

if __package__ and "." in __package__:
    from ..database.db import get_db_connection
    from .security import (
        sanitize_text,
        validate_coordinates,
        validate_enum,
        validate_http_url,
    )
else:
    from database.db import get_db_connection
    from services.security import (
        sanitize_text,
        validate_coordinates,
        validate_enum,
        validate_http_url,
    )

VALID_REPORT_TYPES = ("heat", "waterlogging", "flood")
VALID_SEVERITIES = ("low", "medium", "high")
MAX_DESCRIPTION_LENGTH = 1000
MAX_PHOTO_URL_LENGTH = 500
DEFAULT_REPORT_LIMIT = 50
MAX_REPORT_LIMIT = 200


def _db_connection():
    """Resolve the connection from the app's configured database path."""
    return get_db_connection(current_app.config.get("DATABASE"))


def _row_to_dict(row):
    """Convert a SQLite row object into a plain dictionary."""
    return dict(row) if row is not None else None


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


def _parse_limit(value):
    """Parse a page size, defaulting to 50 and capping at 200."""
    if value is None or value == "":
        return DEFAULT_REPORT_LIMIT
    if isinstance(value, bool):
        raise ValueError("limit must be a positive integer.")
    try:
        parsed = int(value)
    except (TypeError, ValueError) as error:
        raise ValueError("limit must be a positive integer.") from error
    if parsed <= 0:
        raise ValueError("limit must be greater than 0.")
    return min(parsed, MAX_REPORT_LIMIT)


def _parse_report_type(value):
    try:
        return validate_enum(value, VALID_REPORT_TYPES, "report_type")
    except ValueError as error:
        allowed = ", ".join(VALID_REPORT_TYPES)
        raise ValueError(f"report_type must be one of: {allowed}.") from error


def _parse_severity(value):
    try:
        return validate_enum(value, VALID_SEVERITIES, "severity")
    except ValueError as error:
        allowed = ", ".join(VALID_SEVERITIES)
        raise ValueError(f"severity must be one of: {allowed}.") from error


def validate_report_payload(data):
    """Validate incoming report payload against schema.sql constraints."""
    if not isinstance(data, dict):
        raise ValueError("Request body must be a JSON object.")

    report_type = _parse_report_type(data.get("report_type"))
    severity = _parse_severity(data.get("severity"))

    # bool is a subclass of int, so float(True) would silently become 1.0; the
    # report contract requires JSON numbers, not booleans.
    for field_name in ("latitude", "longitude"):
        if isinstance(data.get(field_name), bool):
            raise ValueError("Please provide valid lat and lon parameters.")

    latitude, longitude, error_message = validate_coordinates(
        data.get("latitude"),
        data.get("longitude"),
    )
    if error_message:
        raise ValueError(error_message)

    location_id = _parse_optional_location_id(data.get("location_id"))

    # sanitize_text strips control characters and enforces the length cap
    description = sanitize_text(
        data.get("description"),
        max_length=MAX_DESCRIPTION_LENGTH,
    )
    # validate_http_url rejects javascript:, data: and other non-http(s) schemes
    photo_url = validate_http_url(
        data.get("photo_url"),
        max_length=MAX_PHOTO_URL_LENGTH,
    )

    return {
        "location_id": location_id,
        "report_type": report_type,
        "latitude": latitude,
        "longitude": longitude,
        "severity": severity,
        "description": description or None,
        "photo_url": photo_url,
    }


def create_report(data):
    """Validate and insert a new community report into SQLite."""
    cleaned = validate_report_payload(data)
    connection = _db_connection()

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
        normalized_type = _parse_report_type(report_type)
        conditions.append("cr.report_type = ?")
        params.append(normalized_type)

    if severity:
        normalized_severity = _parse_severity(severity)
        conditions.append("cr.severity = ?")
        params.append(normalized_severity)

    where_clause = f"WHERE {' AND '.join(conditions)}" if conditions else ""
    parsed_limit = _parse_limit(limit)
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

    connection = _db_connection()
    try:
        rows = connection.execute(query, params).fetchall()
        return [_row_to_dict(row) for row in rows]
    finally:
        connection.close()
