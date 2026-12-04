"""Unit tests for backend/services/geo_service.py."""

import pytest

from services import geo_service as gs


# ---------------------------------------------------------------------------
# States and union territories
# ---------------------------------------------------------------------------


def test_state_and_ut_counts():
    states = gs.list_states()
    assert len(states) == 36

    state_records = [s for s in states if s["type"] == "state"]
    ut_records = [s for s in states if s["type"] == "ut"]

    assert len(state_records) == 28
    assert len(ut_records) == 8
    assert len({s["code"] for s in states}) == 36
    assert len({s["name"] for s in states}) == 36


def test_every_state_has_required_fields():
    for state in gs.list_states():
        assert set(state) == {"code", "name", "type"}
        assert state["type"] in {"state", "ut"}
        assert state["code"].strip()
        assert state["name"].strip()


def test_obsolete_union_territories_are_absent():
    names = {state["name"] for state in gs.list_states()}
    assert "Dadra and Nagar Haveli and Daman and Diu" in names
    assert "Daman and Diu" not in names
    assert "Dadra and Nagar Haveli" not in names


@pytest.mark.parametrize("code", ["KA", "ka", " Ka "])
def test_state_lookup_is_case_insensitive(code):
    assert gs.state_by_code(code)["name"] == "Karnataka"


@pytest.mark.parametrize("code", ["ZZ", "", None])
def test_state_lookup_returns_none_for_unknown(code):
    assert gs.state_by_code(code) is None


# ---------------------------------------------------------------------------
# Districts and locations
# ---------------------------------------------------------------------------


def test_district_filtering_and_lookup():
    all_districts = gs.list_districts()
    assert len(all_districts) == 10

    karnataka = gs.list_districts("KA")
    assert {d["code"] for d in karnataka} == {
        "KA-DAKSHINA-KANNADA",
        "KA-BENGALURU-URBAN",
    }

    assert gs.list_districts("zz") == []
    assert gs.district_by_code("ka-dakshina-kannada")["name"] == "Dakshina Kannada"
    assert gs.district_by_code("NOPE") is None


def test_location_listing():
    locations = gs.list_locations()
    assert len(locations) == 10
    assert len({loc["id"] for loc in locations}) == 10


def test_location_filtering_by_state_and_district():
    karnataka = gs.list_locations("KA")
    assert {loc["id"] for loc in karnataka} == {"mng-mangaluru", "ka-bengaluru"}

    dakshina_kannada = gs.list_locations(district_code="KA-DAKSHINA-KANNADA")
    assert [loc["id"] for loc in dakshina_kannada] == ["mng-mangaluru"]

    assert gs.list_locations("ZZ") == []
    assert gs.list_locations(district_code="NOPE") == []


@pytest.mark.parametrize("district", ["KA-DAKSHINA-KANNADA", "ka-dakshina-kannada"])
def test_service_level_district_filter_is_case_insensitive(district):
    matches = gs.list_locations(district_code=district)
    assert [loc["id"] for loc in matches] == ["mng-mangaluru"]


def test_no_location_claims_to_be_monitored():
    levels = {loc["level"] for loc in gs.list_locations()}
    assert levels == {"demo", "planned"}
    assert "monitored" not in levels


def test_every_location_resolves_to_a_known_state_and_district():
    state_codes = {state["code"] for state in gs.list_states()}
    districts = {district["code"]: district for district in gs.list_districts()}

    for location in gs.list_locations():
        assert location["stateCode"] in state_codes
        assert location["districtCode"] in districts
        assert districts[location["districtCode"]]["stateCode"] == location["stateCode"]
        assert gs.is_inside_india_bbox(location["lat"], location["lng"])


# ---------------------------------------------------------------------------
# Haversine
# ---------------------------------------------------------------------------


def test_haversine_zero_distance():
    assert gs.haversine_km(12.9141, 74.8560, 12.9141, 74.8560) == 0


def test_haversine_is_symmetric():
    forward = gs.haversine_km(12.9141, 74.8560, 28.6139, 77.2090)
    backward = gs.haversine_km(28.6139, 77.2090, 12.9141, 74.8560)
    assert forward == pytest.approx(backward, abs=1e-9)


def test_haversine_known_distance():
    # Mangaluru -> Delhi, roughly 1763 km.
    assert gs.haversine_km(12.9141, 74.8560, 28.6139, 77.2090) == pytest.approx(1762.6, abs=1.0)


def test_haversine_matches_short_known_distance():
    # Mangaluru -> Bengaluru, roughly 297 km.
    assert gs.haversine_km(12.9141, 74.8560, 12.9716, 77.5946) == pytest.approx(296.8, abs=1.0)


def test_haversine_is_not_naive_degrees():
    """Longitude must be scaled by cos(latitude).

    Two points 1 degree apart in longitude at 12.9N are ~108 km apart, not the
    ~157 km a naive sqrt(dlat^2 + dlng^2) would suggest.
    """
    east_west = gs.haversine_km(12.9141, 74.8560, 12.9141, 75.8560)
    north_south = gs.haversine_km(12.9141, 74.8560, 13.9141, 74.8560)
    assert east_west == pytest.approx(108.4, abs=1.5)
    assert north_south == pytest.approx(111.2, abs=1.0)
    assert east_west < north_south


# ---------------------------------------------------------------------------
# Nearest lookups
# ---------------------------------------------------------------------------


def test_nearest_location_at_the_demo_centre():
    hit = gs.nearest_location(12.9141, 74.8560)
    assert hit["location"]["id"] == "mng-mangaluru"
    assert hit["distance_km"] == pytest.approx(0, abs=0.01)


def test_nearest_location_far_from_any_city():
    hit = gs.nearest_location(28.6139, 77.2090)  # Delhi
    assert hit["distance_km"] > 100
    # Being the nearest registered location does not make it applicable.
    assert hit["distance_km"] > hit["location"]["coverageRadiusKm"]


def test_nearest_district_returns_a_registered_district():
    hit = gs.nearest_district(12.9141, 74.8560)
    assert hit["district"]["code"] == "KA-DAKSHINA-KANNADA"
    assert hit["distance_km"] == pytest.approx(0, abs=0.01)


def test_nearest_district_ordering_from_delhi():
    hit = gs.nearest_district(28.6139, 77.2090)
    # No district in the registry is near Delhi, so the nearest is far away.
    assert hit["distance_km"] > 500


# ---------------------------------------------------------------------------
# Coverage classification
# ---------------------------------------------------------------------------


def test_coverage_payload_separates_the_three_concerns():
    coverage = gs.coverage_for_point(12.9141, 74.8560)
    assert set(coverage) == {"query", "geographic", "monitoring", "demo"}
    assert set(coverage["geographic"]) == {"inBoundingBox", "nearestRegisteredDistrict", "note"}
    assert set(coverage["monitoring"]) >= {"level", "nearestLocation", "withinRadius", "note"}
    assert set(coverage["demo"]) == {"datasetId", "applicable"}


def test_demo_coverage_at_mangaluru():
    coverage = gs.coverage_for_point(12.9141, 74.8560)
    assert coverage["monitoring"]["level"] == "demo"
    assert coverage["monitoring"]["withinRadius"] is True
    assert coverage["demo"] == {"datasetId": "mangaluru-demo", "applicable": True}
    assert coverage["geographic"]["inBoundingBox"] is True


def test_demo_dataset_id_and_radius_come_from_the_registry():
    location = next(
        loc for loc in gs.list_locations() if loc["id"] == "mng-mangaluru"
    )
    coverage = gs.coverage_for_point(12.9141, 74.8560)
    assert coverage["demo"]["datasetId"] == location["datasetId"]
    assert coverage["monitoring"]["nearestLocation"]["coverageRadiusKm"] == location["coverageRadiusKm"]
    assert location["coverageRadiusKm"] == 25


def test_planned_location_is_geographic_not_monitored():
    coverage = gs.coverage_for_point(19.0760, 72.8777)  # Mumbai
    assert coverage["monitoring"]["level"] == "geographic"
    assert coverage["monitoring"]["withinRadius"] is True
    assert coverage["demo"] == {"datasetId": None, "applicable": False}
    assert coverage["monitoring"]["nearestLocation"]["level"] == "planned"


@pytest.mark.parametrize(
    "lat,lon",
    [
        (13.20, 74.856),   # inside the old buggy frontend radius, outside the real one
        (13.18, 74.79),
        (28.6139, 77.2090),  # Delhi
    ],
)
def test_no_coverage_outside_the_location_radius(lat, lon):
    coverage = gs.coverage_for_point(lat, lon)
    assert coverage["monitoring"]["level"] == "none"
    assert coverage["monitoring"]["withinRadius"] is False
    assert coverage["demo"]["applicable"] is False
    assert coverage["demo"]["datasetId"] is None


def test_demo_coverage_stops_at_the_registry_radius():
    location = next(loc for loc in gs.list_locations() if loc["id"] == "mng-mangaluru")
    radius = location["coverageRadiusKm"]

    # ~1 km inside the radius (north along the meridian).
    inside_lat = location["lat"] + (radius - 1) / 111.2
    outside_lat = location["lat"] + (radius + 1) / 111.2

    inside = gs.coverage_for_point(inside_lat, location["lng"])
    outside = gs.coverage_for_point(outside_lat, location["lng"])

    assert inside["monitoring"]["level"] == "demo"
    assert outside["monitoring"]["level"] == "none"


def test_outside_india_has_no_coverage():
    coverage = gs.coverage_for_point(51.5074, -0.1278)  # London
    assert coverage["geographic"]["inBoundingBox"] is False
    assert coverage["monitoring"]["level"] == "none"
    assert coverage["demo"]["applicable"] is False


@pytest.mark.parametrize(
    "name,lat,lon",
    [
        ("Kathmandu", 27.7172, 85.3240),
        ("Dhaka", 23.8103, 90.4125),
        ("Colombo", 6.9271, 79.8612),
        ("Thimphu", 27.4728, 89.6390),
    ],
)
def test_neighbouring_countries_fall_inside_the_bounding_box(name, lat, lon):
    """Documents the known limitation: the field is a bounding box, not a border.

    These points are inside the box, so inBoundingBox is true, but they must
    still resolve to no coverage with no demo dataset.
    """
    coverage = gs.coverage_for_point(lat, lon)

    assert coverage["geographic"]["inBoundingBox"] is True, name
    assert coverage["monitoring"]["level"] == "none", name
    assert coverage["demo"] == {"datasetId": None, "applicable": False}, name


def test_london_is_outside_the_bounding_box():
    assert gs.is_inside_india_bbox(51.5074, -0.1278) is False
    assert gs.is_inside_india_bbox(12.9141, 74.8560) is True


def test_geographic_district_is_reported_even_without_monitoring():
    coverage = gs.coverage_for_point(13.20, 74.856)
    district = coverage["geographic"]["nearestRegisteredDistrict"]
    assert district is not None
    assert district["code"] == "KA-DAKSHINA-KANNADA"
    assert district["distanceKm"] > 25


# ---------------------------------------------------------------------------
# Coordinate validation helpers
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "lat,lon",
    [
        (999, 0),
        (0, 999),
        (-91, 0),
        (0, -181),
        ("abc", 0),
        (0, None),
        (float("nan"), 0),
        (0, float("inf")),
    ],
)
def test_validate_coordinates_rejects_invalid_input(lat, lon):
    assert gs.validate_coordinates(lat, lon) is not None


@pytest.mark.parametrize("lat,lon", [(12.9141, 74.8560), (-33.9, 151.2), (0, 0)])
def test_validate_coordinates_accepts_valid_input(lat, lon):
    assert gs.validate_coordinates(lat, lon) is None


# ---------------------------------------------------------------------------
# Summary
# ---------------------------------------------------------------------------


def test_coverage_summary_shape():
    summary = gs.coverage_summary()
    assert summary["states"] == 36
    assert summary["statesOfType"] == {"state": 28, "ut": 8}
    assert summary["registeredDistricts"] == 10
    assert summary["registeredLocations"] == 10
    assert summary["locationsByLevel"]["monitored"] == 0
    assert summary["locationsByLevel"]["demo"] == 1
    assert summary["districtCompleteness"] == "registry_only"
    assert summary["knownGap"]
