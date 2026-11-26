"""Security hardening: secret checks, login limits, cookie flags, API docs, response headers."""

import pytest
from fastapi.testclient import TestClient

from app.auth import MAX_FAILED_LOGINS, LoginLimiter
from app.config import EXAMPLE_PASSWORD, EXAMPLE_SECRET, Settings, check_secrets, load_settings
from app.main import create_app

from .conftest import PASSWORD

GOOD_PASSWORD = "a-long-admin-password"
GOOD_SECRET = "x" * 43


# ---- Secret checks at startup ----


def test_good_secrets_accepted():
    check_secrets(GOOD_PASSWORD, GOOD_SECRET)


@pytest.mark.parametrize(
    "password, secret, message",
    [
        ("", GOOD_SECRET, "must be set"),
        (GOOD_PASSWORD, "", "must be set"),
        (EXAMPLE_PASSWORD, GOOD_SECRET, "ADMIN_PASSWORD is too weak"),
        ("short-pass1", GOOD_SECRET, "ADMIN_PASSWORD is too weak"),  # 11 characters
        (GOOD_PASSWORD, EXAMPLE_SECRET, "SESSION_SECRET is too weak"),
        (GOOD_PASSWORD, "x" * 31, "SESSION_SECRET is too weak"),
    ],
)
def test_weak_or_example_secrets_rejected(password, secret, message):
    with pytest.raises(RuntimeError, match=message):
        check_secrets(password, secret)


def test_load_settings_rejects_example_values(monkeypatch):
    monkeypatch.setattr("app.config.load_dotenv", lambda *a, **k: None)
    monkeypatch.setenv("ADMIN_PASSWORD", EXAMPLE_PASSWORD)
    monkeypatch.setenv("SESSION_SECRET", EXAMPLE_SECRET)
    with pytest.raises(RuntimeError, match="too weak"):
        load_settings()


def test_load_settings_reads_flags(monkeypatch, tmp_path):
    monkeypatch.setattr("app.config.load_dotenv", lambda *a, **k: None)
    monkeypatch.setenv("ADMIN_PASSWORD", GOOD_PASSWORD)
    monkeypatch.setenv("SESSION_SECRET", GOOD_SECRET)
    monkeypatch.setenv("DATA_DIR", str(tmp_path))
    monkeypatch.setenv("COOKIE_SECURE", "true")
    monkeypatch.delenv("API_DOCS", raising=False)
    settings = load_settings()
    assert settings.cookie_secure is True
    assert settings.api_docs is False


# ---- Login attempt limit ----


def _fail(client: TestClient):
    return client.post("/api/auth/login", json={"password": "wrong"})


def test_login_blocked_after_too_many_failures(client):
    for _ in range(MAX_FAILED_LOGINS):
        assert _fail(client).status_code == 401
    r = _fail(client)
    assert r.status_code == 429
    assert "Too many wrong passwords" in r.json()["detail"]
    assert int(r.headers["Retry-After"]) > 0
    # Even the right password is refused while blocked.
    assert client.post("/api/auth/login", json={"password": PASSWORD}).status_code == 429


def test_successful_login_resets_failures(client):
    for _ in range(MAX_FAILED_LOGINS - 1):
        _fail(client)
    assert client.post("/api/auth/login", json={"password": PASSWORD}).status_code == 200
    for _ in range(MAX_FAILED_LOGINS):
        assert _fail(client).status_code == 401


def test_limiter_unblocks_after_window():
    now = [1000.0]
    limiter = LoginLimiter(max_failures=2, window_seconds=60, clock=lambda: now[0])
    limiter.record_failure("1.2.3.4")
    now[0] += 10
    limiter.record_failure("1.2.3.4")
    assert limiter.retry_after("1.2.3.4") == 50
    assert limiter.retry_after("5.6.7.8") == 0  # other addresses are not affected
    now[0] += 50
    assert limiter.retry_after("1.2.3.4") == 0


# ---- Cookie flags ----


def _login_cookie_header(app) -> str:
    r = TestClient(app).post("/api/auth/login", json={"password": PASSWORD})
    assert r.status_code == 200
    return r.headers["set-cookie"].lower()


def test_cookie_not_secure_by_default(app):
    header = _login_cookie_header(app)
    assert "httponly" in header
    assert "samesite=lax" in header
    assert "secure" not in header.replace("samesite", "")


def test_cookie_secure_when_enabled(settings):
    settings.cookie_secure = True
    app = create_app(settings)
    try:
        assert "; secure" in _login_cookie_header(app)
    finally:
        app.state.engine.dispose()


# ---- API docs ----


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


# ---- Security headers ----


@pytest.mark.parametrize("path", ["/api/health", "/api/auth/me", "/api/admin/songs"])
def test_security_headers_on_every_response(client, path):
    r = client.get(path)
    assert r.headers["x-frame-options"] == "SAMEORIGIN"
    assert r.headers["x-content-type-options"] == "nosniff"
    assert r.headers["referrer-policy"] == "strict-origin-when-cross-origin"


# ---- Behind a reverse proxy (Caddy in production) ----


def _behind_proxy(app) -> TestClient:
    """The app wrapped the way uvicorn wraps it when FORWARDED_ALLOW_IPS trusts the proxy."""
    from uvicorn.middleware.proxy_headers import ProxyHeadersMiddleware

    return TestClient(ProxyHeadersMiddleware(app, trusted_hosts="*"))


def test_login_limit_uses_forwarded_client_address(app):
    proxy = _behind_proxy(app)
    blocked = {"X-Forwarded-For": "203.0.113.5"}
    for _ in range(MAX_FAILED_LOGINS + 1):
        proxy.post("/api/auth/login", json={"password": "wrong"}, headers=blocked)
    assert proxy.post("/api/auth/login", json={"password": "wrong"}, headers=blocked).status_code == 429
    # Another visitor coming through the same proxy is not blocked by the first one's guesses.
    other = {"X-Forwarded-For": "198.51.100.7"}
    assert proxy.post("/api/auth/login", json={"password": PASSWORD}, headers=other).status_code == 200
