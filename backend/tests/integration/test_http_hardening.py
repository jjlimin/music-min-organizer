"""API docs are off unless enabled, and security headers are on every response."""

import pytest
from fastapi.testclient import TestClient

from app.main import create_app


@pytest.mark.parametrize("path", ["/docs", "/redoc", "/openapi.json"])
def test_api_docs_off_by_default(client, path):
    assert client.get(path).status_code == 404


def test_api_docs_on_when_enabled(settings):
    settings.api_docs = True
    app = create_app(settings)
    try:
        client = TestClient(app)
        assert client.get("/docs").status_code == 200
        assert client.get("/openapi.json").json()["info"]["title"] == "Music Ministry Organizer"
    finally:
        app.state.engine.dispose()


@pytest.mark.parametrize("path", ["/api/health", "/api/auth/me", "/api/admin/songs"])
def test_security_headers_on_every_response(client, path):
    r = client.get(path)
    assert r.headers["x-frame-options"] == "SAMEORIGIN"
    assert r.headers["x-content-type-options"] == "nosniff"
    assert r.headers["referrer-policy"] == "strict-origin-when-cross-origin"
