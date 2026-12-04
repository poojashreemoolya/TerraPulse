from flask import Blueprint, jsonify

if __package__ and "." in __package__:
    from ..services.dashboard_service import get_dashboard_summary
    from ..services.security import rate_limit
else:
    from services.dashboard_service import get_dashboard_summary
    from services.security import rate_limit

dashboard_bp = Blueprint("dashboard", __name__)


@dashboard_bp.route("/api/dashboard", methods=["GET"])
@rate_limit(scope="public")
def dashboard_summary():
    """Return summary counts and recent activity for the dashboard."""
    summary = get_dashboard_summary()
    return jsonify({
        "success": True,
        "summary": summary,
    }), 200
