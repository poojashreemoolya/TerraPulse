"""Unit tests for the geography reference-data validators."""

import copy

import pytest

from services import geo_service as gs
from services.geo_service import GeoDataError

VALID_STATES = {
    "states": [
        {"code": "KA", "name": "Karnataka", "type": "state"},
        {"code": "MH", "name": "Maharashtra", "type": "state"},
        {"code": "DL", "name": "Delhi", "type": "ut"},
    ],
    "_meta": {"expectedTotal": 3, "expectedStateCount": 2, "expectedUtCount": 1},
}

STATE_CODES = {"KA", "MH", "DL"}

VALID_REGISTRY = {
    "districts": [
        {
            "code": "KA-DEMO",
            "name": "Demo District",
            "stateCode": "KA",
            "referencePoint": {"lat": 12.9, "lng": 74.8},
            "referencePointKind": "city_centre",
        }
    ],
    "locations": [
        {
            "id": "demo-city",
            "name": "Demo City",
            "stateCode": "KA",
            "districtCode": "KA-DEMO",
            "lat": 12.9,
            "lng": 74.8,
            "level": "demo",
            "coverageRadiusKm": 25,
            "datasetId": "demo-dataset",
        }
    ],
}


def _mutate(payload, mutate):
    clone = copy.deepcopy(payload)
    mutate(clone)
    return clone


# ---------------------------------------------------------------------------
# States
# ---------------------------------------------------------------------------


def test_valid_states_payload_passes():
    assert gs._validate_states(VALID_STATES) == STATE_CODES


@pytest.mark.parametrize(
    "mutate,expected_fragment",
    [
        (lambda p: p["states"].pop(), "Expected 3 states/UTs"),
        (lambda p: p["states"][1].update(code="KA"), "Duplicate state code"),
        (lambda p: p["states"][1].update(name="Karnataka"), "Duplicate state name"),
        (lambda p: p["states"][0].update(type="province"), "invalid type"),
        (lambda p: p["states"][0].pop("code"), "has no code"),
        (lambda p: p["states"][0].update(name="  "), "has no name"),
        (lambda p: p.__setitem__("states", []), "non-empty 'states' list"),
        (lambda p: p.pop("states"), "non-empty 'states' list"),
        (lambda p: p["_meta"].update(expectedStateCount=3), "Expected 3 states"),
        (lambda p: p["_meta"].update(expectedUtCount=2), "Expected 2 union territories"),
        (lambda p: p.__setitem__("states", ["not-an-object"]), "not an object"),
    ],
)
def test_invalid_states_payload_is_rejected(mutate, expected_fragment):
    with pytest.raises(GeoDataError) as error:
        gs._validate_states(_mutate(VALID_STATES, mutate))
    assert expected_fragment in str(error.value)


# ---------------------------------------------------------------------------
# Registry
# ---------------------------------------------------------------------------


def test_valid_registry_payload_passes():
    index = gs._validate_registry(copy.deepcopy(VALID_REGISTRY), STATE_CODES)
    assert set(index) == {"KA-DEMO"}


@pytest.mark.parametrize(
    "mutate,expected_fragment",
    [
        (lambda p: p["districts"][0].update(stateCode="ZZ"), "unknown state 'ZZ'"),
        (lambda p: p["locations"][0].update(districtCode="NOPE"), "unknown district 'NOPE'"),
        (lambda p: p["locations"][0].update(stateCode="MH"), "is not in state MH"),
        (lambda p: p["locations"][0].update(datasetId=None), "must declare a datasetId"),
        (lambda p: p["locations"][0].update(level="live"), "invalid level 'live'"),
        (lambda p: p["locations"][0].update(coverageRadiusKm=0), "invalid coverageRadiusKm"),
        (lambda p: p["locations"][0].update(lat="12.9"), "non-numeric coordinates"),
        (lambda p: p["districts"][0].update(referencePoint={"lat": 51.5, "lng": -0.1}), "outside India"),
        (lambda p: p["districts"].append(copy.deepcopy(p["districts"][0])), "Duplicate district code"),
        (lambda p: p["locations"].append(copy.deepcopy(p["locations"][0])), "Duplicate location id"),
        (lambda p: p.__setitem__("districts", []), "non-empty 'districts' list"),
        (lambda p: p.pop("locations"), "must contain a 'locations' list"),
        (lambda p: p["districts"][0].pop("name"), "has no name"),
    ],
)
def test_invalid_registry_payload_is_rejected(mutate, expected_fragment):
    with pytest.raises(GeoDataError) as error:
        gs._validate_registry(_mutate(VALID_REGISTRY, mutate), STATE_CODES)
    assert expected_fragment in str(error.value)


# ---------------------------------------------------------------------------
# The bundled files satisfy the same validators
# ---------------------------------------------------------------------------


def test_bundled_states_file_is_valid():
    codes = gs._validate_states(gs._load_json(gs.STATES_PATH))
    assert len(codes) == 36


def test_bundled_registry_file_is_valid():
    codes = gs._validate_states(gs._load_json(gs.STATES_PATH))
    index = gs._validate_registry(gs._load_json(gs.REGISTRY_PATH), codes)
    assert len(index) == 10


def test_malformed_json_raises_geo_data_error(tmp_path):
    bad = tmp_path / "broken.json"
    bad.write_text("{not json", encoding="utf-8")
    with pytest.raises(GeoDataError) as error:
        gs._load_json(bad)
    assert "not valid JSON" in str(error.value)
