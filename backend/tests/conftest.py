import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.config import Settings  # noqa: E402
from app.main import create_app  # noqa: E402

PASSWORD = "test-password"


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
    return TestClient(app)


@pytest.fixture
def admin(app) -> TestClient:
    c = TestClient(app)
    r = c.post("/api/auth/login", json={"password": PASSWORD})
    assert r.status_code == 200
    return c
