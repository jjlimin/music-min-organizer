"""The API server also serves the built React app."""

from fastapi.testclient import TestClient

from app.main import create_app


def test_serves_built_frontend_with_spa_fallback(settings, tmp_path):
    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text("<html>app</html>")
    (dist / "assets" / "app.js").write_text("console.log(1)")
    (dist / "favicon.svg").write_text("<svg/>")
    settings.frontend_dir = dist
    app = create_app(settings)
    c = TestClient(app)
    assert c.get("/assets/app.js").text == "console.log(1)"
    assert c.get("/favicon.svg").text == "<svg/>"
    assert c.get("/t/some-token/events/3").text == "<html>app</html>"  # client-side route
    assert c.get("/admin/events/1/print").text == "<html>app</html>"
    assert c.get("/../../etc/passwd").text == "<html>app</html>"
    assert c.get("/api/does-not-exist").status_code == 404
    assert c.get("/api/admin/events").status_code == 401
    app.state.engine.dispose()


def test_index_html_is_never_reused_without_checking(settings, tmp_path):
    """After an update the browser must load the new bundle on a normal reload."""
    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text("<html>app</html>")
    (dist / "assets" / "app-abc123.js").write_text("console.log(1)")
    settings.frontend_dir = dist
    app = create_app(settings)
    c = TestClient(app)
    for path in ["/", "/admin", "/admin/events/1", "/t/token/events/3", "/index.html"]:
        r = c.get(path)
        assert r.text == "<html>app</html>", path
        assert r.headers.get("cache-control") == "no-cache", path
    assert "no-cache" not in c.get("/assets/app-abc123.js").headers.get("cache-control", "")
    app.state.engine.dispose()
