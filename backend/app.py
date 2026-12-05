import logging
import os
from pathlib import Path
import sys

from flask import Flask, g, jsonify, request
from flask_cors import CORS

if __package__:
    from .database.db import init_db
    from .routes.climate_routes import climate_bp
    from .routes.dashboard_routes import dashboard_bp
    from .routes.reports_routes import reports_bp
    from .routes.weather_routes import weather_bp
    from .routes.air_quality_routes import air_quality_bp
    from .routes.geo import geo_bp
    from .services.geo_service import GeoDataError
    from .services.security import (
        SlidingWindowRateLimiter,
        load_security_config,
        rate_limit,
    )
else:
    BACKEND_DIR = Path(__file__).resolve().parent
    if str(BACKEND_DIR) not in sys.path:
        sys.path.insert(0, str(BACKEND_DIR))
    from database.db import init_db
    from routes.climate_routes import climate_bp
    from routes.dashboard_routes import dashboard_bp
    from routes.reports_routes import reports_bp
    from routes.weather_routes import weather_bp
    from routes.air_quality_routes import air_quality_bp
    from routes.geo import geo_bp
    from services.geo_service import GeoDataError
    from services.security import (
        SlidingWindowRateLimiter,
        load_security_config,
        rate_limit,
    )

logger = logging.getLogger(__name__)


def handle_internal_error(error):
    original = getattr(error, "original_exception", None) or error
    logger.error("Unhandled error on %s", request.path, exc_info=original)

    if not request.path.startswith("/api/"):
        default_response = getattr(error, "get_response", None)
        if default_response is not None:
            return default_response()

    return jsonify({"success": False, "error": "Internal server error."}), 500


def create_app(test_config=None):
    flask_app = Flask(__name__)
    flask_app.config.update(load_security_config())

    if test_config:
        flask_app.config.update(test_config)

    if flask_app.config.get("INIT_DB", True):
        init_db(db_path=flask_app.config.get("DATABASE"))

    flask_app.extensions["rate_limiter"] = SlidingWindowRateLimiter()

    # Restrict cross-origin access to configured frontend origins
    CORS(
        flask_app,
        resources={r"/*": {"origins": flask_app.config.get("CORS_ORIGINS", [])}},
    )

    @flask_app.after_request
    def apply_security_headers(response):
        for header, value in getattr(g, "rate_limit_headers", {}).items():
            response.headers.setdefault(header, value)

        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        if request.is_secure or flask_app.config.get("APP_ENV") == "production":
            response.headers.setdefault(
                "Strict-Transport-Security",
                "max-age=31536000; includeSubDomains",
            )
        return response

    @flask_app.route("/")
    @rate_limit(scope="public")
    def home():
        return jsonify({
            "project": "TerraPulse",
            "message": "Hyperlocal Climate Risk Intelligence Platform",
            "status": "running"
        })

    @flask_app.route("/api/health", methods=["GET"])
    @rate_limit(scope="public")
    def health():
        return jsonify({
            "success": True,
            "status": "running",
            "message": "TerraPulse backend is running!"
        })

    @flask_app.errorhandler(400)
    def handle_bad_request(_error):
        return jsonify({"success": False, "error": "Bad request."}), 400

    @flask_app.errorhandler(404)
    def handle_not_found(error):
        if request.path.startswith("/api/"):
            return jsonify({"success": False, "error": "Resource not found."}), 404
        return error.get_response()

    @flask_app.errorhandler(405)
    def handle_method_not_allowed(error):
        if request.path.startswith("/api/"):
            return jsonify({"success": False, "error": "Method not allowed."}), 405
        return error.get_response()

    @flask_app.errorhandler(413)
    def handle_payload_too_large(_error):
        return jsonify({"success": False, "error": "Request payload too large."}), 413

    @flask_app.errorhandler(429)
    def handle_rate_limit(_error):
        return jsonify({"success": False, "error": "Rate limit exceeded."}), 429

    @flask_app.errorhandler(GeoDataError)
    def handle_geo_data_error(error):
        return jsonify({
            "success": False,
            "error": f"Geography reference data is unavailable: {error}",
        }), 500

    flask_app.register_error_handler(Exception, handle_internal_error)

    flask_app.register_blueprint(geo_bp)
    flask_app.register_blueprint(weather_bp)
    flask_app.register_blueprint(air_quality_bp)
    flask_app.register_blueprint(climate_bp)
    flask_app.register_blueprint(reports_bp)
    flask_app.register_blueprint(dashboard_bp)

    return flask_app


app = create_app()

if __name__ == "__main__":
    is_debug = (
        os.environ.get("FLASK_DEBUG", "true").lower() == "true"
        and app.config.get("APP_ENV") != "production"
    )
    app.run(debug=is_debug, port=5000)
