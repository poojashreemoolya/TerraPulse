"""Shared pytest fixtures for the TerraPulse backend.

Tests run against the real Flask app and the real reference data files. Nothing
here reaches the network.
"""

import sys
from pathlib import Path

import pytest

# Make `services`, `routes` and `app` importable when pytest is invoked from any
# working directory (the project runs them from backend/).
BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app import app  # noqa: E402  (import after sys.path setup)
from services import geo_service as gs  # noqa: E402


@pytest.fixture(autouse=True)
def clear_geo_caches():
    """Reference data is cached with lru_cache.

    Clear it around every test so a test that points the loader at a broken file
    cannot leak into the next one.
    """
    def clear():
        gs.states_payload.cache_clear()
        gs.registry_payload.cache_clear()
        gs._district_index.cache_clear()

    clear()
    yield
    clear()


@pytest.fixture()
def client():
    return app.test_client()
