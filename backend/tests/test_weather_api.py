"""API tests for the /api/weather endpoint.

The upstream Open-Meteo call is served by a fake ``requests.get``; nothing here
touches the network.
"""

import json

import pytest
import requests

from app import app
from services import weather_service as ws


@pytest.fixture(autouse=True)
def clear_weather_cache():
    ws.clear_cache()
    yield
    ws.clear_cache()


def build_payload():
    times = [f"2026-12-03T{hour:02d}:00" for hour in range(15, 24)] + [
        f"2026-12-04T{hour:02d}:00" for hour in range(24)
    ]
    return {
        "latitude": 12.9,
        "longitude": 74.85,
        "timezone": "Asia/Kolkata",
        "utc_offset_seconds": 19800,
        "elevation": 22.0,
        "current_units": {"temperature_2m": "°C", "precipitation": "mm", "rain": "mm"},
        "current": {
            "time": "2026-12-04T14:30",
            "temperature_2m": 27.4,
            "precipitation": 1.6,
            "rain": 1.4,
        },
        "hourly_units": {
            "precipitation": "mm",
            "rain": "mm",
            "precipitation_probability": "%",
        },
        "hourly": {
            "time": times,
            "precipitation": [0.5] * 9 + [0.25] * 14 + [2.0] + [0.0] * 9,
            "rain": [0.5] * 9 + [0.25] * 14 + [1.8] + [0.0] * 9,
            "precipitation_probability": [40] * 33,
        },
        "daily_units": {
            "precipitation_sum": "mm",
            "precipitation_probability_max": "%",
        },
        "daily": {
            "time": ["2026-12-04", "2026-12-05", "2026-12-06"],
            "precipitation_sum": [12.0, 6.0, 1.0],
            "precipitation_probability_max": [76, 62, 18],
        },
    }


class FakeResponse:
    def __init__(self, payload, status_code=200):
        self._payload = payload
        self.status_code = status_code

    def raise_for_status(self):
        if self.status_code >= 400:
            raise requests.HTTPError(f"HTTP {self.status_code}")

    def json(self):
        return self._payload


@pytest.fixture()
def fake_upstream(monkeypatch):
    def _fake_get(url, params=None, timeout=None):
        return FakeResponse(build_payload())

    monkeypatch.setattr(ws.requests, "get", _fake_get)


# ---------------------------------------------------------------------------
# Happy path
# ---------------------------------------------------------------------------


def test_weather_success_payload_shape(client, fake_upstream):
    payload = client.get("/api/weather?lat=12.9141&lon=74.8560").get_json()

    assert payload["success"] is True
    # Backward-compatible keys the frontend already reads.
    assert "current_weather" in payload
    assert payload["current_weather"]["rain"] == 1.4
    assert "units" in payload
    assert payload["units"]["rain"] == "mm"
    # New rainfall keys.
    assert payload["rainfall"]["last_1h_mm"] is not None
    assert payload["rainfall"]["last_24h_mm"] is not None
    assert isinstance(payload["hourly_forecast"], list)
    assert len(payload["hourly_forecast"]) == 10
    assert isinstance(payload["daily_forecast"], list)
    assert len(payload["daily_forecast"]) == 3
    assert payload["location"]["timezone"] == "Asia/Kolkata"
    assert payload["source"]["provider"] == "Open-Meteo"
    assert payload["updated_at"].endswith("Z")


def test_weather_preserves_current_weather_key_name(client, fake_upstream):
    payload = client.get("/api/weather?lat=12.9141&lon=74.8560").get_json()
    assert payload["current_weather"]["temperature_2m"] == 27.4


# ---------------------------------------------------------------------------
# Invalid input
# ---------------------------------------------------------------------------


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
        "lat=12.9",
    ],
)
def test_weather_invalid_coordinates_are_json_400(client, query):
    resp = client.get(f"/api/weather?{query}")
    assert resp.status_code == 400
    assert resp.content_type.startswith("application/json")
    assert resp.get_json()["success"] is False


def test_weather_missing_both_parameters_is_json_400(client):
    resp = client.get("/api/weather")
    assert resp.status_code == 400
    assert resp.get_json()["success"] is False


# ---------------------------------------------------------------------------
# Upstream failure
# ---------------------------------------------------------------------------


def test_weather_upstream_failure_returns_502(client, monkeypatch):
    def _raise(*args, **kwargs):
        raise requests.Timeout("timed out")

    monkeypatch.setattr(ws.requests, "get", _raise)
    resp = client.get("/api/weather?lat=12.9141&lon=74.8560")

    assert resp.status_code == 502
    assert resp.content_type.startswith("application/json")
    assert resp.get_json()["success"] is False


def test_weather_upstream_http_error_returns_502(client, monkeypatch):
    monkeypatch.setattr(
        ws.requests, "get", lambda *args, **kwargs: FakeResponse({}, status_code=500)
    )
    resp = client.get("/api/weather?lat=12.9141&lon=74.8560")

    assert resp.status_code == 502
    assert resp.get_json()["success"] is False


# ---------------------------------------------------------------------------
# Route registration
# ---------------------------------------------------------------------------


def test_weather_route_is_registered(client):
    assert client.get("/api/weather?lat=12.9141&lon=74.8560").status_code in (200, 502)
