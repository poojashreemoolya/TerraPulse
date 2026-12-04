import os

from flask import Flask, jsonify, request
from flask_cors import CORS
from routes.geo import geo_bp
from services.geo_service import GeoDataError
from services.weather_service import get_current_weather

app = Flask(__name__)

# Allow communication from the React frontend
CORS(app)

# Geography / coverage endpoints
app.register_blueprint(geo_bp)


# ---------------------------------------------------------------------------
# JSON error handling
# ---------------------------------------------------------------------------


def _api_error(message, status):
    return jsonify({"success": False, "error": message}), status


@app.errorhandler(GeoDataError)
def handle_geo_data_error(error):
    return _api_error(f"Geography reference data is unavailable: {error}", 500)


@app.errorhandler(404)
def handle_not_found(error):
    if request.path.startswith("/api/"):
        return _api_error("Endpoint not found.", 404)
    return error.get_response()


@app.errorhandler(405)
def handle_method_not_allowed(error):
    if request.path.startswith("/api/"):
        return _api_error("Method not allowed for this endpoint.", 405)
    return error.get_response()


@app.errorhandler(500)
def handle_internal_error(error):
    original = getattr(error, "original_exception", None) or error
    app.logger.error("Unhandled error on %s", request.path, exc_info=original)

    if not request.path.startswith("/api/"):
        default_response = getattr(error, "get_response", None)
        if default_response is not None:
            return default_response()

    return _api_error("Internal server error.", 500)


@app.route("/")
def home():
    return jsonify({
        "project": "TerraPulse",
        "message": "Hyperlocal Climate Risk Intelligence Platform",
        "status": "running"
    })


@app.route("/api/health", methods=["GET"])
def health():
    return jsonify({
        "success": True,
        "status": "running",
        "message": "TerraPulse backend is running!"
    })
@app.route("/api/weather", methods=["GET"])
def weather():
    try:
        latitude = float(request.args.get("lat"))
        longitude = float(request.args.get("lon"))

        if not (-90 <= latitude <= 90):
            return jsonify({"success": False, "error": "Invalid latitude"}), 400

        if not (-180 <= longitude <= 180):
            return jsonify({"success": False, "error": "Invalid longitude"}), 400

        result = get_current_weather(latitude, longitude)

        if not result["success"]:
            return jsonify(result), 502

        return jsonify(result), 200

    except (TypeError, ValueError):
        return jsonify({
            "success": False,
            "error": "Please provide valid lat and lon parameters."
        }), 400

if __name__ == "__main__":
    # Debug (reloader + interactive debugger) is opt-in, so a plain
    # `python app.py` never exposes the Werkzeug debugger.
    debug = os.environ.get("FLASK_DEBUG") == "1"
    app.run(debug=debug, port=5000)