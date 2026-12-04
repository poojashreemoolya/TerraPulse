import os

from flask import Flask, jsonify, request
from flask_cors import CORS
from routes.geo import geo_bp
from routes.weather import weather_bp
from services.geo_service import GeoDataError

app = Flask(__name__)

# Allow communication from the React frontend
CORS(app)

# Geography / coverage endpoints
app.register_blueprint(geo_bp)

# Weather and live rainfall endpoints
app.register_blueprint(weather_bp)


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


if __name__ == "__main__":
    # Debug (reloader + interactive debugger) is opt-in, so a plain
    # `python app.py` never exposes the Werkzeug debugger.
    debug = os.environ.get("FLASK_DEBUG") == "1"
    app.run(debug=debug, port=5000)