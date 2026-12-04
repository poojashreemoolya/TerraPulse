from flask import Blueprint, jsonify, request

if __package__ and "." in __package__:
    from ..services.air_quality_service import get_current_air_quality
    from ..services.security import rate_limit, validate_coordinates
else:
    from services.air_quality_service import get_current_air_quality
    from services.security import rate_limit, validate_coordinates

air_quality_bp = Blueprint("air_quality", __name__)


@air_quality_bp.route("/api/air-quality", methods=["GET"])
@rate_limit(scope="public")
def air_quality():
    latitude, longitude, error_message = validate_coordinates(
        request.args.get("lat"),
        request.args.get("lon"),
    )
    if error_message:
        return jsonify({"success": False, "error": error_message}), 400

    result = get_current_air_quality(latitude, longitude)

    if not result["success"]:
        return jsonify(result), 502

    return jsonify(result), 200
