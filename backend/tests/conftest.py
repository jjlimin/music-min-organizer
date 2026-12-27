"""Shared fixtures for every backend test.

Each test gets its own app on a fresh, empty data folder (tmp_path), so tests never share data
and never touch the real ./data folder.

Tests in tests/unit/ are marked "unit" and tests in tests/integration/ are marked "integration"
automatically, so either group can be run on its own:  pytest -m unit
"""

import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.config import Settings  # noqa: E402
from app.main import create_app  # noqa: E402
from tests.factories import PASSWORD  # noqa: E402

TESTS_DIR = Path(__file__).resolve().parent


def pytest_collection_modifyitems(items):
    for item in items:
        layer = Path(item.path).resolve().relative_to(TESTS_DIR).parts[0]
        if layer in ("unit", "integration"):
            item.add_marker(layer)


@pytest.fixture
def settings(tmp_path: Path) -> Settings:
    return Settings(data_dir=tmp_path / "data", admin_password=PASSWORD, session_secret="test-secret")


@pytest.fixture
def app(settings: Settings):
    app = create_app(settings)
    yield app
    app.state.engine.dispose()


@pytest.fixture
def client(app) -> TestClient:
    """A visitor with no login."""
    return TestClient(app)


@pytest.fixture
def admin(app) -> TestClient:
    """A client already logged in as the admin."""
    c = TestClient(app)
    r = c.post("/api/auth/login", json={"password": PASSWORD})
    assert r.status_code == 200
    return c
