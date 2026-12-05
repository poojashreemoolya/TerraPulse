import math

from flask import Blueprint, jsonify, request

from services.weather_service import get_current_weather

weather_bp = Blueprint("weather", __name__, url_prefix="/api")


def _error(message, status):
    return jsonify({"success": False, "error": message}), status


@weather_bp.route("/weather", methods=["GET"])
def weather():
    try:
        latitude = float(request.args.get("lat"))
        longitude = float(request.args.get("lon"))
    except (TypeError, ValueError):
        return _error("Please provide valid lat and lon parameters.", 400)

    # float("nan") and float("inf") parse fine but are not usable coordinates.
    if not math.isfinite(latitude):
        return _error("Invalid latitude", 400)

    if not math.isfinite(longitude):
        return _error("Invalid longitude", 400)

    if not (-90 <= latitude <= 90):
        return _error("Invalid latitude", 400)

    if not (-180 <= longitude <= 180):
        return _error("Invalid longitude", 400)

    result = get_current_weather(latitude, longitude)

    if not result.get("success"):
        return jsonify(result), 502

    return jsonify(result), 200
