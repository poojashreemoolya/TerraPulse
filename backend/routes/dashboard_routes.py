from flask import Blueprint, jsonify
from services.dashboard_service import get_dashboard_summary

dashboard_bp = Blueprint("dashboard", __name__)


@dashboard_bp.route("/api/dashboard", methods=["GET"])
def dashboard_summary():
    """Return summary counts and recent activity for the dashboard."""
    summary = get_dashboard_summary()
    return jsonify({
        "success": True,
        "summary": summary,
    }), 200
