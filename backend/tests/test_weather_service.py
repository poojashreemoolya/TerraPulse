"""Tests for the Open-Meteo rainfall service.

Every HTTP call is served by a fake ``requests.get``; nothing here touches the
network.
"""

import pytest
import requests

from services import weather_service as ws


# ---------------------------------------------------------------------------
# Fixtures and helpers
# ---------------------------------------------------------------------------


@pytest.fixture(autouse=True)
def clear_weather_cache():
    ws.clear_cache()
    yield
    ws.clear_cache()


def build_hourly_times():
    """Two days of hourly buckets ending at 2026-12-04T23:00."""
    return [f"2026-12-03T{hour:02d}:00" for hour in range(24)] + [
        f"2026-12-04T{hour:02d}:00" for hour in range(24)
    ]


def build_payload():
    times = build_hourly_times()

    # 24 hours ending at 2026-12-04T14:00: nine hours of 0.5 mm on Dec 3
    # (15:00-23:00), fourteen hours of 0.25 mm on Dec 4 (00:00-13:00) and
    # 2.0 mm for the current hour.
    precipitation = [0.0] * 15 + [0.5] * 9 + [0.25] * 14 + [2.0] + [0.0] * 9
    rain = [0.0] * 15 + [0.5] * 9 + [0.25] * 14 + [1.8] + [0.0] * 9
    probability = [(index * 3) % 101 for index in range(len(times))]

    return {
        "latitude": 12.9,
        "longitude": 74.85,
        "timezone": "Asia/Kolkata",
        "utc_offset_seconds": 19800,
        "elevation": 22.0,
        "current_units": {
            "temperature_2m": "°C",
            "relative_humidity_2m": "%",
            "precipitation": "mm",
            "rain": "mm",
        },
        "current": {
            "time": "2026-12-04T14:30",
            "temperature_2m": 27.4,
            "relative_humidity_2m": 81,
            "apparent_temperature": 31.2,
            "precipitation": 1.6,
            "rain": 1.4,
            "weather_code": 63,
            "wind_speed_10m": 18.0,
            "wind_direction_10m": 245,
        },
        "hourly_units": {
            "precipitation": "mm",
            "rain": "mm",
            "precipitation_probability": "%",
        },
        "hourly": {
            "time": times,
            "precipitation": precipitation,
            "rain": rain,
            "precipitation_probability": probability,
        },
        "daily_units": {
            "precipitation_sum": "mm",
            "precipitation_probability_max": "%",
        },
        "daily": {
            "time": [
                "2026-12-02",
                "2026-12-03",
                "2026-12-04",
                "2026-12-05",
                "2026-12-06",
            ],
            "precipitation_sum": [4.0, 19.5, 12.25, 6.0, 0.5],
            "precipitation_probability_max": [40, 88, 76, 62, 18],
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
def fake_get(monkeypatch):
    """Patch requests.get and record every call."""
    calls = []

    def _fake_get(url, params=None, timeout=None):
        calls.append({"url": url, "params": params, "timeout": timeout})
        return FakeResponse(build_payload())

    monkeypatch.setattr(ws.requests, "get", _fake_get)
    return calls


# ---------------------------------------------------------------------------
# Request shape
# ---------------------------------------------------------------------------


def test_request_asks_for_current_hourly_and_daily_rainfall(fake_get):
    ws.get_current_weather(12.9141, 74.856)

    params = fake_get[0]["params"]
    assert fake_get[0]["url"] == ws.OPEN_METEO_URL
    assert fake_get[0]["timeout"] == ws.REQUEST_TIMEOUT_SECONDS
    assert params["latitude"] == 12.9141
    assert params["longitude"] == 74.856
    assert params["timezone"] == "auto"
    assert params["past_days"] == ws.PAST_DAYS
    assert params["forecast_days"] == ws.FORECAST_DAYS
    assert "precipitation_probability" in params["hourly"]
    assert "precipitation_sum" in params["daily"]
    assert "precipitation_probability_max" in params["daily"]
    assert "rain" in params["current"]


# ---------------------------------------------------------------------------
# Normalisation
# ---------------------------------------------------------------------------


def test_payload_is_normalised_with_accumulations(fake_get):
    result = ws.get_current_weather(12.9141, 74.856)

    assert result["success"] is True
    assert result["rainfall"]["last_1h_mm"] == 2.0
    assert result["rainfall"]["last_24h_mm"] == 10.0
    assert result["rainfall"]["unit"] == "mm"
    assert result["rainfall"]["observed_at"] == "2026-12-04T14:30"
    assert result["rainfall"]["basis"]


def test_current_weather_and_units_stay_for_existing_consumers(fake_get):
    result = ws.get_current_weather(12.9141, 74.856)

    # The pre-existing frontend reads exactly these two keys.
    assert result["current_weather"]["temperature_2m"] == 27.4
    assert result["current_weather"]["rain"] == 1.4
    assert result["units"]["rain"] == "mm"
    assert result["units"]["precipitation_probability"] == "%"
    assert result["units"]["precipitation_sum"] == "mm"

    assert result["location"]["timezone"] == "Asia/Kolkata"
    assert result["location"]["latitude"] == 12.9
    assert result["source"]["provider"] == "Open-Meteo"
    assert result["updated_at"].endswith("Z")


def test_hourly_forecast_starts_at_the_current_hour(fake_get):
    result = ws.get_current_weather(12.9141, 74.856)
    hourly = result["hourly_forecast"]

    assert hourly[0]["time"] == "2026-12-04T14:00"
    assert hourly[0]["precipitation_mm"] == 2.0
    assert hourly[0]["rain_mm"] == 1.8
    assert hourly[0]["precipitation_probability_pct"] == 13
    # Only buckets up to the end of the provided series are returned.
    assert len(hourly) == 10
    assert hourly[-1]["time"] == "2026-12-04T23:00"


def test_hourly_forecast_is_capped_at_the_configured_window(monkeypatch):
    payload = build_payload()
    payload["hourly"]["time"] = [
        f"2026-12-{1 + index // 24:02d}T{index % 24:02d}:00" for index in range(60)
    ]
    for key in ("precipitation", "rain", "precipitation_probability"):
        payload["hourly"][key] = [1.0] * 60
    payload["current"]["time"] = "2026-12-01T00:15"

    monkeypatch.setattr(ws.requests, "get", lambda *args, **kwargs: FakeResponse(payload))
    result = ws.get_current_weather(12.9, 74.8)

    assert len(result["hourly_forecast"]) == ws.HOURLY_FORECAST_HOURS


def test_daily_forecast_excludes_past_days(fake_get):
    result = ws.get_current_weather(12.9141, 74.856)
    daily = result["daily_forecast"]

    assert [day["date"] for day in daily] == [
        "2026-12-04",
        "2026-12-05",
        "2026-12-06",
    ]
    assert daily[0]["precipitation_total_mm"] == 12.25
    assert daily[0]["precipitation_probability_max_pct"] == 76


def test_accumulation_is_null_when_the_window_is_incomplete(monkeypatch):
    payload = build_payload()
    payload["hourly"]["precipitation"][20] = None  # inside the 24h window

    monkeypatch.setattr(ws.requests, "get", lambda *args, **kwargs: FakeResponse(payload))
    result = ws.get_current_weather(12.9, 74.8)

    assert result["rainfall"]["last_1h_mm"] == 2.0
    assert result["rainfall"]["last_24h_mm"] is None


def test_current_time_with_seconds_still_matches_its_hour(fake_get):
    payload = build_payload()
    payload["current"]["time"] = "2026-12-04T14:30:45Z"

    result = ws.get_current_weather(12.9, 74.8)

    assert result["rainfall"]["last_24h_mm"] == 10.0


def test_accumulation_is_null_without_matching_current_hour(monkeypatch):
    payload = build_payload()
    payload["current"]["time"] = "2026-12-07T09:00"

    monkeypatch.setattr(ws.requests, "get", lambda *args, **kwargs: FakeResponse(payload))
    result = ws.get_current_weather(12.9, 74.8)

    assert result["rainfall"]["last_1h_mm"] is None
    assert result["rainfall"]["last_24h_mm"] is None
    assert result["hourly_forecast"] == []


# ---------------------------------------------------------------------------
# Failure handling
# ---------------------------------------------------------------------------


def test_timeout_returns_error_instead_of_raising(monkeypatch):
    def _raise(*args, **kwargs):
        raise requests.Timeout("timed out")

    monkeypatch.setattr(ws.requests, "get", _raise)
    result = ws.get_current_weather(12.9, 74.8)

    assert result["success"] is False
    assert "timed out" in result["error"].lower()


def test_network_error_returns_generic_error(monkeypatch):
    def _raise(*args, **kwargs):
        raise requests.ConnectionError("https://api.open-meteo.com connection refused")

    monkeypatch.setattr(ws.requests, "get", _raise)
    result = ws.get_current_weather(12.9, 74.8)

    assert result["success"] is False
    # Upstream detail must not be forwarded to clients.
    assert "api.open-meteo.com" not in result["error"]


def test_http_error_status_returns_error(monkeypatch):
    monkeypatch.setattr(
        ws.requests,
        "get",
        lambda *args, **kwargs: FakeResponse({}, status_code=500),
    )
    result = ws.get_current_weather(12.9, 74.8)

    assert result["success"] is False


def test_malformed_payload_returns_error(monkeypatch):
    monkeypatch.setattr(
        ws.requests, "get", lambda *args, **kwargs: FakeResponse({"latitude": 12.9})
    )
    result = ws.get_current_weather(12.9, 74.8)

    assert result["success"] is False
    assert "unexpected" in result["error"].lower()


# ---------------------------------------------------------------------------
# Caching
# ---------------------------------------------------------------------------


def test_repeated_requests_use_the_short_lived_cache(fake_get):
    first = ws.get_current_weather(12.9141, 74.856)
    second = ws.get_current_weather(12.9141, 74.856)

    assert len(fake_get) == 1
    assert first == second

    # A different point is a different cache entry.
    ws.get_current_weather(19.076, 72.8777)
    assert len(fake_get) == 2


def test_cache_can_be_bypassed(fake_get):
    ws.get_current_weather(12.9141, 74.856)
    ws.get_current_weather(12.9141, 74.856, use_cache=False)

    assert len(fake_get) == 2


def test_failures_are_not_cached(monkeypatch):
    calls = []

    def _fake_get(*args, **kwargs):
        calls.append(1)
        if len(calls) == 1:
            raise requests.Timeout("timed out")
        return FakeResponse(build_payload())

    monkeypatch.setattr(ws.requests, "get", _fake_get)

    assert ws.get_current_weather(12.9, 74.8)["success"] is False
    assert ws.get_current_weather(12.9, 74.8)["success"] is True
    assert len(calls) == 2


def test_cached_payload_is_not_shared_mutable_state(fake_get):
    first = ws.get_current_weather(12.9141, 74.856)
    first["rainfall"]["last_1h_mm"] = -999

    second = ws.get_current_weather(12.9141, 74.856)
    assert second["rainfall"]["last_1h_mm"] == 2.0
    assert len(fake_get) == 1
