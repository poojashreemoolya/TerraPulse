from flask import Blueprint, jsonify, request

if __package__ and "." in __package__:
    from ..services.security import rate_limit, validate_coordinates
    from ..services.weather_service import get_current_weather
else:
    from services.security import rate_limit, validate_coordinates
    from services.weather_service import get_current_weather

weather_bp = Blueprint("weather", __name__)


@weather_bp.route("/api/weather", methods=["GET"])
@rate_limit(scope="public")
def weather():
    latitude, longitude, error_message = validate_coordinates(
        request.args.get("lat"),
        request.args.get("lon"),
    )
    if error_message:
        return jsonify({"success": False, "error": error_message}), 400

    result = get_current_weather(latitude, longitude)

    if not result["success"]:
        return jsonify(result), 502

    return jsonify(result), 200
