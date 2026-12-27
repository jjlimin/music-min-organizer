"""Admin login, logout, session cookie, and the wrong-password limit."""

from fastapi.testclient import TestClient

from app.auth import MAX_FAILED_LOGINS
from app.main import create_app
from tests.factories import PASSWORD


def test_me_requires_login(client):
    assert client.get("/api/auth/me").status_code == 401


def test_wrong_password_rejected(client):
    r = client.post("/api/auth/login", json={"password": "nope"})
    assert r.status_code == 401
    assert client.get("/api/auth/me").status_code == 401


def test_login_and_logout(client):
    r = client.post("/api/auth/login", json={"password": PASSWORD})
    assert r.status_code == 200
    assert "mmo_admin" in client.cookies
    assert client.get("/api/auth/me").status_code == 200
    client.post("/api/auth/logout")
    assert client.get("/api/auth/me").status_code == 401


def test_tampered_cookie_rejected(client):
    client.cookies.set("mmo_admin", "forged-value")
    assert client.get("/api/auth/me").status_code == 401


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
