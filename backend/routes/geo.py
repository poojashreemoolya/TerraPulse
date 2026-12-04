from flask import Blueprint, jsonify, request

if __package__ and "." in __package__:
    from ..services.geo_service import (
        coverage_for_point,
        coverage_summary,
        district_by_code,
        list_districts,
        list_locations,
        list_states,
        state_by_code,
        validate_coordinates,
    )
else:
    from services.geo_service import (
        coverage_for_point,
        coverage_summary,
        district_by_code,
        list_districts,
        list_locations,
        list_states,
        state_by_code,
        validate_coordinates,
    )

geo_bp = Blueprint("geo", __name__, url_prefix="/api/geo")


def _error(message, status=400):
    return jsonify({"success": False, "error": message}), status


@geo_bp.route("/states", methods=["GET"])
def states():
    states = list_states()
    return jsonify(
        {
            "success": True,
            "count": len(states),
            "states": [
                {
                    "code": state["code"],
                    "name": state["name"],
                    "type": state["type"],
                }
                for state in states
            ],
        }
    )


@geo_bp.route("/districts", methods=["GET"])
def districts():
    state_code = request.args.get("state")

    if state_code:
        state = state_by_code(state_code)
        if state is None:
            return _error(f"Unknown state code: {state_code}")
    else:
        state = None

    records = list_districts(state_code)
    return jsonify(
        {
            "success": True,
            "count": len(records),
            "registryOnly": True,
            "knownGap": (
                "Registry of registered districts only. This is not a complete "
                "national district list."
            ),
            "state": state["code"] if state else None,
            "districts": [
                {
                    "code": record["code"],
                    "name": record["name"],
                    "stateCode": record["stateCode"],
                    "referencePoint": record["referencePoint"],
                    "referencePointKind": record["referencePointKind"],
                }
                for record in records
            ],
        }
    )


@geo_bp.route("/locations", methods=["GET"])
def locations():
    state_code = request.args.get("state")
    district_code = request.args.get("district")

    if state_code:
        state = state_by_code(state_code)
        if state is None:
            return _error(f"Unknown state code: {state_code}")
        state_code = state["code"]

    if district_code:
        district = district_by_code(district_code)
        if district is None:
            return _error(f"Unknown district code: {district_code}")
        district_code = district["code"]

    records = list_locations(state_code, district_code)
    return jsonify(
        {
            "success": True,
            "count": len(records),
            "locations": [
                {
                    "id": record["id"],
                    "name": record["name"],
                    "stateCode": record["stateCode"],
                    "districtCode": record["districtCode"],
                    "lat": record["lat"],
                    "lng": record["lng"],
                    "level": record["level"],
                    "coverageRadiusKm": record["coverageRadiusKm"],
                    "datasetId": record.get("datasetId"),
                }
                for record in records
            ],
        }
    )


@geo_bp.route("/nearest", methods=["GET"])
def nearest():
    lat = request.args.get("lat")
    lon = request.args.get("lon")

    error = validate_coordinates(lat, lon)
    if error:
        return _error(error)

    return jsonify({"success": True, **coverage_for_point(float(lat), float(lon))})


@geo_bp.route("/coverage", methods=["GET"])
def coverage():
    return jsonify({"success": True, **coverage_summary()})
