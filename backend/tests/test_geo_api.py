"""API tests for the /api/geo/* endpoints."""

import json
import logging

import pytest
from werkzeug.exceptions import InternalServerError

from app import app, handle_internal_error
from services import geo_service as gs


# ---------------------------------------------------------------------------
# States
# ---------------------------------------------------------------------------


def test_states_endpoint(client):
    resp = client.get("/api/geo/states")
    assert resp.status_code == 200

    payload = resp.get_json()
    assert payload["success"] is True
    assert payload["count"] == 36

    types = [state["type"] for state in payload["states"]]
    assert types.count("state") == 28
    assert types.count("ut") == 8
    assert len({state["code"] for state in payload["states"]}) == 36


# ---------------------------------------------------------------------------
# Districts
# ---------------------------------------------------------------------------


def test_districts_endpoint_is_explicitly_a_registry(client):
    payload = client.get("/api/geo/districts").get_json()
    assert payload["success"] is True
    assert payload["count"] == 10
    assert payload["registryOnly"] is True
    assert payload["knownGap"]


@pytest.mark.parametrize("state_code", ["KA", "ka"])
def test_districts_filtered_by_state(client, state_code):
    payload = client.get(f"/api/geo/districts?state={state_code}").get_json()
    assert payload["state"] == "KA"
    assert payload["count"] == 2
    assert {d["code"] for d in payload["districts"]} == {
        "KA-DAKSHINA-KANNADA",
        "KA-BENGALURU-URBAN",
    }


def test_districts_unknown_state_is_json_400(client):
    resp = client.get("/api/geo/districts?state=ZZ")
    assert resp.status_code == 400
    assert resp.content_type.startswith("application/json")
    assert resp.get_json()["success"] is False
    assert "ZZ" in resp.get_json()["error"]


# ---------------------------------------------------------------------------
# Locations
# ---------------------------------------------------------------------------


def test_locations_endpoint(client):
    payload = client.get("/api/geo/locations").get_json()
    assert payload["count"] == 10


def test_locations_filtered_by_state(client):
    payload = client.get("/api/geo/locations?state=KA").get_json()
    assert payload["count"] == 2
    assert {loc["id"] for loc in payload["locations"]} == {"mng-mangaluru", "ka-bengaluru"}


@pytest.mark.parametrize("district", ["KA-DAKSHINA-KANNADA", "ka-dakshina-kannada"])
def test_locations_filtered_by_district_is_case_insensitive(client, district):
    payload = client.get(f"/api/geo/locations?district={district}").get_json()
    assert payload["count"] == 1
    assert payload["locations"][0]["id"] == "mng-mangaluru"


def test_locations_unknown_state_is_json_400(client):
    resp = client.get("/api/geo/locations?state=ZZ")
    assert resp.status_code == 400
    assert resp.content_type.startswith("application/json")


def test_locations_unknown_district_is_json_400(client):
    resp = client.get("/api/geo/locations?district=NOPE")
    assert resp.status_code == 400
    assert resp.content_type.startswith("application/json")
    assert "NOPE" in resp.get_json()["error"]


# ---------------------------------------------------------------------------
# Nearest / coverage classification
# ---------------------------------------------------------------------------


def test_nearest_demo_coverage(client):
    payload = client.get("/api/geo/nearest?lat=12.9141&lon=74.8560").get_json()

    assert payload["success"] is True
    assert payload["monitoring"]["level"] == "demo"
    assert payload["demo"] == {"applicable": True, "datasetId": "mangaluru-demo"}
    assert payload["monitoring"]["nearestLocation"]["coverageRadiusKm"] == 25
    assert payload["geographic"]["inBoundingBox"] is True
    assert payload["geographic"]["nearestRegisteredDistrict"]["code"] == "KA-DAKSHINA-KANNADA"


def test_nearest_planned_location_is_geographic(client):
    payload = client.get("/api/geo/nearest?lat=19.0760&lon=72.8777").get_json()
    assert payload["monitoring"]["level"] == "geographic"
    assert payload["demo"]["applicable"] is False
    assert payload["demo"]["datasetId"] is None


@pytest.mark.parametrize("lat,lon", [(13.20, 74.856), (13.18, 74.79), (28.6139, 77.209)])
def test_nearest_outside_coverage_reports_none(client, lat, lon):
    payload = client.get(f"/api/geo/nearest?lat={lat}&lon={lon}").get_json()
    assert payload["monitoring"]["level"] == "none"
    assert payload["monitoring"]["withinRadius"] is False
    assert payload["demo"] == {"applicable": False, "datasetId": None}


def test_nearest_outside_india(client):
    payload = client.get("/api/geo/nearest?lat=51.5074&lon=-0.1278").get_json()
    assert payload["geographic"]["inBoundingBox"] is False
    assert payload["monitoring"]["level"] == "none"


def test_neighbouring_country_is_inside_the_box_but_has_no_coverage(client):
    payload = client.get("/api/geo/nearest?lat=27.7172&lon=85.3240").get_json()  # Kathmandu
    assert payload["geographic"]["inBoundingBox"] is True
    assert payload["monitoring"]["level"] == "none"
    assert payload["demo"] == {"applicable": False, "datasetId": None}


# ---------------------------------------------------------------------------
# Invalid input
# ---------------------------------------------------------------------------


def test_nearest_missing_parameters_is_json_400(client):
    resp = client.get("/api/geo/nearest")
    assert resp.status_code == 400
    assert resp.content_type.startswith("application/json")
    assert resp.get_json()["success"] is False


@pytest.mark.parametrize(
    "query",
    [
        "lat=999&lon=0",
        "lat=0&lon=999",
        "lat=-91&lon=0",
        "lat=0&lon=-181",
        "lat=abc&lon=0",
        "lat=0&lon=abc",
        "lat=NaN&lon=0",
        "lat=0&lon=Infinity",
        "lat=&lon=",
    ],
)
def test_nearest_invalid_coordinates_are_json_400(client, query):
    resp = client.get(f"/api/geo/nearest?{query}")
    assert resp.status_code == 400
    assert resp.content_type.startswith("application/json")
    assert resp.get_json()["success"] is False


# ---------------------------------------------------------------------------
# Summary
# ---------------------------------------------------------------------------


def test_coverage_summary_endpoint(client):
    payload = client.get("/api/geo/coverage").get_json()
    assert payload["success"] is True
    assert payload["states"] == 36
    assert payload["statesOfType"] == {"state": 28, "ut": 8}
    assert payload["registeredDistricts"] == 10
    assert payload["registeredLocations"] == 10
    assert payload["locationsByLevel"] == {"monitored": 0, "demo": 1, "planned": 9}
    assert payload["districtCompleteness"] == "registry_only"


# ---------------------------------------------------------------------------
# JSON error responses
# ---------------------------------------------------------------------------


def test_unknown_api_route_returns_json_404(client):
    resp = client.get("/api/does-not-exist")
    assert resp.status_code == 404
    assert resp.content_type.startswith("application/json")
    assert resp.get_json() == {"success": False, "error": "Endpoint not found."}


def test_wrong_method_returns_json_405(client):
    resp = client.post("/api/geo/states")
    assert resp.status_code == 405
    assert resp.content_type.startswith("application/json")
    assert resp.get_json()["success"] is False


def test_existing_endpoints_still_work(client):
    assert client.get("/api/health").status_code == 200
    assert client.get("/").status_code == 200


def test_non_api_404_keeps_default_response(client):
    resp = client.get("/definitely-not-a-page")
    assert resp.status_code == 404
    assert not resp.content_type.startswith("application/json")


def test_missing_states_file_returns_json_500(client, monkeypatch, tmp_path):
    monkeypatch.setattr(gs, "STATES_PATH", tmp_path / "missing-states.json")

    resp = client.get("/api/geo/states")
    assert resp.status_code == 500
    assert resp.content_type.startswith("application/json")

    body = resp.get_json()
    assert body["success"] is False
    assert "unavailable" in body["error"].lower()


def test_invalid_registry_reference_returns_json_500(client, monkeypatch, tmp_path):
    broken = {
        "districts": [
            {
                "code": "X-1",
                "name": "Nowhere",
                "stateCode": "ZZ",  # does not exist
                "referencePoint": {"lat": 12.0, "lng": 75.0},
                "referencePointKind": "city_centre",
            }
        ],
        "locations": [],
    }
    path = tmp_path / "broken-registry.json"
    path.write_text(json.dumps(broken), encoding="utf-8")
    monkeypatch.setattr(gs, "REGISTRY_PATH", path)

    resp = client.get("/api/geo/districts")
    assert resp.status_code == 500
    assert resp.content_type.startswith("application/json")
    assert "ZZ" in resp.get_json()["error"]


def test_internal_error_handler_returns_json_for_api_path():
    # jsonify needs a request context; the handler also reads request.path.
    error = InternalServerError(original_exception=RuntimeError("boom"))
    with app.test_request_context("/api/geo/states"):
        body, status = handle_internal_error(error)
        payload = body.get_json()

    assert status == 500
    assert payload == {"success": False, "error": "Internal server error."}


def test_internal_error_handler_keeps_default_response_outside_api():
    error = InternalServerError(original_exception=RuntimeError("boom"))
    with app.test_request_context("/dashboard"):
        response = handle_internal_error(error)

    assert response.status_code == 500
    assert response.content_type.startswith("text/html")


def test_internal_error_handler_logs_the_original_exception(caplog):
    error = InternalServerError(original_exception=RuntimeError("boom-detail"))
    with app.test_request_context("/api/geo/states"):
        with caplog.at_level(logging.ERROR):
            handle_internal_error(error)

    assert "/api/geo/states" in caplog.text
    assert "boom-detail" in caplog.text
