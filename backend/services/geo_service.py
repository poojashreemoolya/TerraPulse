"""Geography and coverage lookups for TerraPulse.

Scope notes (deliberate, see backend/data/coverage_registry.json):
  - State/UT data covers all 36 states and union territories.
  - District data is a REGISTRY, not a national list. It contains only the
    districts referenced by a registered location.
  - A district having a record never implies it is monitored.
"""

import json
import math
from functools import lru_cache
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
STATES_PATH = DATA_DIR / "india_states.json"
REGISTRY_PATH = DATA_DIR / "coverage_registry.json"

EARTH_RADIUS_KM = 6371.0088

# Coarse bounding box for the India map region. It also contains parts of Nepal,
# Bangladesh, Bhutan, Sri Lanka and Myanmar, so callers must treat it as a map
# extent, never as a legal boundary. See is_inside_india_bbox().
INDIA_BBOX = {
    "min_lat": 6.0,
    "max_lat": 38.0,
    "min_lon": 68.0,
    "max_lon": 98.0,
}

COVERAGE_LEVELS = ("monitored", "demo", "planned")


class GeoDataError(RuntimeError):
    """Raised when bundled reference data is missing or malformed."""


def _load_json(path: Path):
    try:
        with path.open(encoding="utf-8") as handle:
            return json.load(handle)
    except FileNotFoundError as error:
        raise GeoDataError(f"Reference data file missing: {path.name}") from error
    except json.JSONDecodeError as error:
        raise GeoDataError(f"Reference data file is not valid JSON: {path.name}") from error


def _require(condition, message):
    if not condition:
        raise GeoDataError(message)


def _validate_states(payload):
    """Validate india_states.json against its own declared invariants."""
    meta = payload.get("_meta") or {}
    states = payload.get("states")
    _require(
        isinstance(states, list) and states,
        "india_states.json must contain a non-empty 'states' list.",
    )

    codes = set()
    names = set()
    type_counts = {"state": 0, "ut": 0}

    for index, state in enumerate(states):
        _require(isinstance(state, dict), f"State record {index} is not an object.")
        code = state.get("code")
        name = state.get("name")
        kind = state.get("type")
        _require(isinstance(code, str) and code.strip(), f"State record {index} has no code.")
        _require(isinstance(name, str) and name.strip(), f"State {code} has no name.")
        _require(kind in type_counts, f"State {code} has invalid type {kind!r}.")
        _require(code not in codes, f"Duplicate state code {code}.")
        _require(name not in names, f"Duplicate state name {name}.")
        codes.add(code)
        names.add(name)
        type_counts[kind] += 1

    expected_total = meta.get("expectedTotal")
    expected_states = meta.get("expectedStateCount")
    expected_uts = meta.get("expectedUtCount")

    _require(
        expected_total is None or len(states) == expected_total,
        f"Expected {expected_total} states/UTs, found {len(states)}.",
    )
    _require(
        expected_states is None or type_counts["state"] == expected_states,
        f"Expected {expected_states} states, found {type_counts['state']}.",
    )
    _require(
        expected_uts is None or type_counts["ut"] == expected_uts,
        f"Expected {expected_uts} union territories, found {type_counts['ut']}.",
    )

    return codes


def _validate_registry(payload, state_codes):
    """Validate coverage_registry.json and its references into the states list."""
    districts = payload.get("districts")
    locations = payload.get("locations")
    _require(
        isinstance(districts, list) and districts,
        "coverage_registry.json must contain a non-empty 'districts' list.",
    )
    _require(
        isinstance(locations, list),
        "coverage_registry.json must contain a 'locations' list.",
    )

    district_index = {}

    for index, district in enumerate(districts):
        _require(isinstance(district, dict), f"District record {index} is not an object.")
        code = district.get("code")
        name = district.get("name")
        state_code = district.get("stateCode")
        point = district.get("referencePoint") or {}
        _require(isinstance(code, str) and code.strip(), f"District record {index} has no code.")
        _require(isinstance(name, str) and name.strip(), f"District {code} has no name.")
        _require(code not in district_index, f"Duplicate district code {code}.")
        _require(
            state_code in state_codes,
            f"District {code} references unknown state {state_code!r}.",
        )
        lat = point.get("lat")
        lng = point.get("lng")
        _require(
            isinstance(lat, (int, float)) and isinstance(lng, (int, float)),
            f"District {code} has non-numeric reference coordinates.",
        )
        _require(
            INDIA_BBOX["min_lat"] <= lat <= INDIA_BBOX["max_lat"]
            and INDIA_BBOX["min_lon"] <= lng <= INDIA_BBOX["max_lon"],
            f"District {code} reference point falls outside India.",
        )
        district_index[code] = district

    location_ids = set()

    for index, location in enumerate(locations):
        _require(isinstance(location, dict), f"Location record {index} is not an object.")
        location_id = location.get("id")
        state_code = location.get("stateCode")
        district_code = location.get("districtCode")
        level = location.get("level")
        radius = location.get("coverageRadiusKm")
        lat = location.get("lat")
        lng = location.get("lng")

        _require(
            isinstance(location_id, str) and location_id.strip(),
            f"Location record {index} has no id.",
        )
        _require(location_id not in location_ids, f"Duplicate location id {location_id}.")
        location_ids.add(location_id)
        _require(
            state_code in state_codes,
            f"Location {location_id} references unknown state {state_code!r}.",
        )
        _require(
            district_code in district_index,
            f"Location {location_id} references unknown district {district_code!r}.",
        )
        _require(
            district_index[district_code]["stateCode"] == state_code,
            f"Location {location_id} district {district_code} is not in state {state_code}.",
        )
        _require(
            level in COVERAGE_LEVELS,
            f"Location {location_id} has invalid level {level!r}.",
        )
        _require(
            isinstance(radius, (int, float)) and radius > 0,
            f"Location {location_id} has invalid coverageRadiusKm.",
        )
        _require(
            isinstance(lat, (int, float)) and isinstance(lng, (int, float)),
            f"Location {location_id} has non-numeric coordinates.",
        )
        _require(
            INDIA_BBOX["min_lat"] <= lat <= INDIA_BBOX["max_lat"]
            and INDIA_BBOX["min_lon"] <= lng <= INDIA_BBOX["max_lon"],
            f"Location {location_id} falls outside India.",
        )
        if level == "demo":
            _require(
                isinstance(location.get("datasetId"), str) and location["datasetId"].strip(),
                f"Demo location {location_id} must declare a datasetId.",
            )

    return district_index


@lru_cache(maxsize=1)
def states_payload():
    payload = _load_json(STATES_PATH)
    _validate_states(payload)
    return payload


@lru_cache(maxsize=1)
def registry_payload():
    payload = _load_json(REGISTRY_PATH)
    _validate_registry(payload, {state["code"] for state in states_payload()["states"]})
    return payload


@lru_cache(maxsize=1)
def _district_index():
    return {district["code"]: district for district in registry_payload()["districts"]}


def list_states():
    return states_payload()["states"]


def state_by_code(code):
    if not code:
        return None
    code = str(code).strip().upper()
    for state in list_states():
        if state["code"] == code:
            return state
    return None


def list_districts(state_code=None):
    districts = registry_payload()["districts"]
    if state_code:
        code = str(state_code).strip().upper()
        districts = [district for district in districts if district["stateCode"] == code]
    return districts


def district_by_code(code):
    if not code:
        return None
    return _district_index().get(str(code).strip().upper())


def list_locations(state_code=None, district_code=None):
    locations = registry_payload()["locations"]
    if state_code:
        code = str(state_code).strip().upper()
        locations = [location for location in locations if location["stateCode"] == code]
    if district_code:
        # Match district_by_code(): accept any casing.
        code = str(district_code).strip().upper()
        locations = [location for location in locations if location["districtCode"] == code]
    return locations


def haversine_km(lat1, lon1, lat2, lon2):
    """Great-circle distance between two points, in kilometres."""
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    delta_phi = phi2 - phi1
    delta_lambda = math.radians(lon2 - lon1)

    a = (
        math.sin(delta_phi / 2) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(delta_lambda / 2) ** 2
    )
    # Clamp guards against floating point drift past 1.0 for antipodal points.
    return 2 * EARTH_RADIUS_KM * math.asin(min(1.0, math.sqrt(a)))


def validate_coordinates(lat, lon):
    """Return an error message for invalid coordinates, otherwise None."""
    try:
        lat = float(lat)
        lon = float(lon)
    except (TypeError, ValueError):
        return "Please provide valid numeric lat and lon parameters."

    if math.isnan(lat) or math.isnan(lon) or math.isinf(lat) or math.isinf(lon):
        return "Coordinates must be finite numbers."
    if not -90 <= lat <= 90:
        return "Invalid latitude: must be between -90 and 90."
    if not -180 <= lon <= 180:
        return "Invalid longitude: must be between -180 and 180."
    return None


def is_inside_india_bbox(lat, lon):
    """Coarse map-extent test, NOT a boundary lookup.

    The box also covers Nepal, Bangladesh, Bhutan, Sri Lanka and Myanmar, so a
    True result means "inside the India map region", not "inside India". The
    response field is named ``inBoundingBox`` for exactly that reason.
    """
    return (
        INDIA_BBOX["min_lat"] <= lat <= INDIA_BBOX["max_lat"]
        and INDIA_BBOX["min_lon"] <= lon <= INDIA_BBOX["max_lon"]
    )


def nearest_district(lat, lon):
    ranked = [
        (haversine_km(lat, lon, district["referencePoint"]["lat"], district["referencePoint"]["lng"]), district)
        for district in list_districts()
    ]
    if not ranked:
        return None
    distance, district = min(ranked, key=lambda item: item[0])
    return {"district": district, "distance_km": round(distance, 2)}


def nearest_location(lat, lon):
    ranked = [
        (haversine_km(lat, lon, location["lat"], location["lng"]), location)
        for location in list_locations()
    ]
    if not ranked:
        return None
    distance, location = min(ranked, key=lambda item: item[0])
    return {"location": location, "distance_km": round(distance, 2)}


def _describe_location(location, distance_km):
    return {
        "id": location["id"],
        "name": location["name"],
        "stateCode": location["stateCode"],
        "districtCode": location["districtCode"],
        "level": location["level"],
        "datasetId": location.get("datasetId"),
        "coverageRadiusKm": location["coverageRadiusKm"],
        "distanceKm": distance_km,
    }


def coverage_for_point(lat, lon):
    """Classify a point into geographic / monitoring / demo coverage.

    The three concerns are returned separately so a caller cannot mistake
    "we know which district this is" for "this place is monitored".
    """
    lat = float(lat)
    lon = float(lon)

    inside_bbox = is_inside_india_bbox(lat, lon)

    district_hit = nearest_district(lat, lon)
    if district_hit is None:
        nearest_district_payload = None
    else:
        district = district_hit["district"]
        nearest_district_payload = {
            "code": district["code"],
            "name": district["name"],
            "stateCode": district["stateCode"],
            "distanceKm": district_hit["distance_km"],
        }

    location_hit = nearest_location(lat, lon)
    if location_hit is None:
        monitoring = {
            "level": "none",
            "nearestLocation": None,
            "note": "No locations are registered.",
        }
        demo_payload = {"datasetId": None, "applicable": False}
    else:
        location = location_hit["location"]
        distance_km = location_hit["distance_km"]
        within_radius = distance_km <= location["coverageRadiusKm"]

        if not within_radius:
            level = "none"
            note = (
                f"Nearest registered location is {distance_km} km away, "
                f"outside its {location['coverageRadiusKm']} km radius."
            )
        elif location["level"] == "demo":
            level = "demo"
            note = "Static sample dataset. Values are illustrative, not measured."
        elif location["level"] == "planned":
            level = "geographic"
            note = "Location is registered for future monitoring but publishes no data yet."
        else:
            level = location["level"]
            note = "Location has a live data pipeline."

        monitoring = {
            "level": level,
            "nearestLocation": _describe_location(location, distance_km),
            "withinRadius": within_radius,
            "note": note,
        }
        demo_payload = {
            "datasetId": location.get("datasetId") if level == "demo" else None,
            "applicable": level == "demo",
        }

    return {
        "query": {"lat": lat, "lon": lon},
        "geographic": {
            "inBoundingBox": inside_bbox,
            "nearestRegisteredDistrict": nearest_district_payload,
            "note": (
                "Coarse bounding-box check plus nearest registered district. "
                "No boundary lookup is performed; districts are a registry, not a national list."
            ),
        },
        "monitoring": monitoring,
        "demo": demo_payload,
    }


def coverage_summary():
    registry = registry_payload()
    locations = registry["locations"]
    return {
        "states": len(list_states()),
        "statesOfType": {
            "state": sum(1 for state in list_states() if state["type"] == "state"),
            "ut": sum(1 for state in list_states() if state["type"] == "ut"),
        },
        "registeredDistricts": len(registry["districts"]),
        "registeredLocations": len(locations),
        "locationsByLevel": {
            level: sum(1 for location in locations if location["level"] == level)
            for level in COVERAGE_LEVELS
        },
        "districtCompleteness": registry["_meta"]["districtCompleteness"],
        "knownGap": registry["_meta"]["knownGap"],
    }
