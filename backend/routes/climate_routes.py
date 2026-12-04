from flask import Blueprint, jsonify, request

if __package__ and "." in __package__:
    from ..services.climate_features_service import get_climate_features
    from ..services.security import rate_limit, validate_coordinates
else:
    from services.climate_features_service import get_climate_features
    from services.security import rate_limit, validate_coordinates

climate_bp = Blueprint("climate", __name__)


@climate_bp.route("/api/climate/context", methods=["GET"])
@rate_limit(scope="public")
def climate_context():
    latitude, longitude, error_message = validate_coordinates(
        request.args.get("lat"),
        request.args.get("lon"),
    )
    if error_message:
        return jsonify({"success": False, "error": error_message}), 400

    result = get_climate_features(latitude, longitude)
    if not result.get("success"):
        return jsonify({
            "success": False,
            "error": result.get("error", "Unable to retrieve climate context."),
        }), 502

    return jsonify({
        "success": True,
        "location": result.get("location"),
        "reference_time": result.get("reference_time"),
        "recent_context": result.get("recent_context"),
        "forecast_context": result.get("forecast_context"),
        "units": result.get("units"),
        "data_quality": result.get("data_quality"),
        "metadata": result.get("metadata"),
    }), 200
