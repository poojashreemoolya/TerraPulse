from flask import Blueprint, jsonify, request

if __package__ and "." in __package__:
    from ..services.report_service import create_report, get_reports
    from ..services.security import rate_limit
else:
    from services.report_service import create_report, get_reports
    from services.security import rate_limit

reports_bp = Blueprint("reports", __name__)


@reports_bp.route("/api/reports", methods=["GET"])
@rate_limit(scope="public")
def list_reports():
    """Return submitted community reports, with optional filters."""
    try:
        report_type = request.args.get("report_type")
        severity = request.args.get("severity")
        limit = request.args.get("limit")

        reports = get_reports(
            report_type=report_type,
            severity=severity,
            limit=limit,
        )
        return jsonify({
            "success": True,
            "count": len(reports),
            "reports": reports,
        }), 200
    except ValueError as error:
        return jsonify({"success": False, "error": str(error)}), 400


@reports_bp.route("/api/reports", methods=["POST"])
@rate_limit(scope="write")
def submit_report():
    """Create and store a new anonymous community report."""
    payload = request.get_json(silent=True)
    if payload is None:
        return jsonify({
            "success": False,
            "error": "Request body must be valid JSON.",
        }), 400

    try:
        report = create_report(payload)
        return jsonify({
            "success": True,
            "message": "Community report submitted successfully.",
            "report": report,
        }), 201
    except ValueError as error:
        return jsonify({"success": False, "error": str(error)}), 400
