from flask import Flask, jsonify, request
from flask_cors import CORS
from database.db import init_db
from routes.dashboard_routes import dashboard_bp
from routes.reports_routes import reports_bp
from services.weather_service import get_current_weather

app = Flask(__name__)

# Allow communication from the React frontend
CORS(app)

# Ensure SQLite tables exist before handling requests
init_db()

# Register Member 4 (Dashboard & Community Reports) routes
app.register_blueprint(reports_bp)
app.register_blueprint(dashboard_bp)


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
    app.run(debug=True, port=5000)