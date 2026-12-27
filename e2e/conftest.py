"""Fixtures for the end-to-end suite.

By default the suite starts its own server (built frontend + API) on a throwaway data folder,
so your real data in ./data is never touched. Build the frontend first: cd frontend && npm run build

To test a server that is already running (for example the Docker container, or production
setup behind Caddy on this computer), give its URL and the data folder it uses. It must use the
password in E2E_PASSWORD (default "e2e-password"). Tests only check the data they create, so
the server doesn't need to be empty.

    python -m pytest e2e --base-url http://127.0.0.1:8765 --data-dir <folder>
    python -m pytest e2e --base-url https://localhost --data-dir <folder> --insecure

Every browser context fails its test if the app opens a native alert / confirm / prompt.
"""

import os
import socket
import ssl
import subprocess
import sys
import tempfile
import time
import urllib.request
import uuid
from pathlib import Path

import pytest
from playwright.sync_api import BrowserContext, Page, Playwright

from support.api import AdminApi, Event
from support.data import PASSWORD
from support.db import Database

ROOT = Path(__file__).resolve().parents[1]
DESKTOP = {"viewport": {"width": 1280, "height": 900}}
PHONE = {"viewport": {"width": 390, "height": 844}, "is_mobile": True, "has_touch": True}


def pytest_addoption(parser):
    parser.addoption("--data-dir", type=Path, help="data folder of the server given with --base-url")
    parser.addoption("--insecure", action="store_true", help="accept a local, untrusted HTTPS certificate")


def _free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def _wait_until_up(url: str, insecure: bool) -> None:
    context = ssl._create_unverified_context() if insecure else None
    for _ in range(150):
        try:
            urllib.request.urlopen(url + "/api/health", timeout=1, context=context)
            return
        except OSError:
            time.sleep(0.2)
    raise RuntimeError(f"server at {url} did not respond")


@pytest.fixture(scope="session")
def insecure(pytestconfig) -> bool:
    return pytestconfig.getoption("--insecure")


@pytest.fixture(scope="session")
def server(pytestconfig, insecure):
    """(base URL, data folder) of the app under test."""
    url = pytestconfig.getoption("--base-url")
    if url:
        data_dir = pytestconfig.getoption("--data-dir")
        if not data_dir:
            pytest.exit("--data-dir is required with --base-url", returncode=4)
        url = url.rstrip("/")
        _wait_until_up(url, insecure)
        yield url, data_dir
        return

    if not (ROOT / "frontend" / "dist" / "index.html").is_file():
        pytest.exit("Build the frontend first: cd frontend && npm run build", returncode=4)
    work = Path(tempfile.mkdtemp(prefix="mmo-e2e-"))
    data_dir = work / "data"
    port = _free_port()
    url = f"http://127.0.0.1:{port}"
    env = {**os.environ, "DATA_DIR": str(data_dir), "ADMIN_PASSWORD": PASSWORD,
           "SESSION_SECRET": "e2e-session-secret-0123456789abcdef"}  # fmt: skip
    log = open(work / "server.log", "w")  # noqa: SIM115 - closed below
    proc = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "app.main:create_app", "--factory", "--port", str(port)],
        cwd=ROOT / "backend", env=env, stdout=log, stderr=subprocess.STDOUT,
    )  # fmt: skip
    try:
        _wait_until_up(url, insecure=False)
        yield url, data_dir
    finally:
        proc.terminate()
        proc.wait(timeout=10)
        log.close()


@pytest.fixture(scope="session")
def base_url(server) -> str:
    """Overrides pytest-playwright's base_url, so page.goto("/admin") works in every test."""
    return server[0]


@pytest.fixture(scope="session")
def db(server) -> Database:
    return Database(server[1])


@pytest.fixture(scope="session")
def browser_context_args(browser_context_args, insecure):
    # No viewport here: pytest-playwright passes these and new_context()'s own arguments side by
    # side, so a key in both would clash. Each context below sets its own viewport.
    return {**browser_context_args, "accept_downloads": True, "ignore_https_errors": insecure}


@pytest.fixture(scope="session")
def api(playwright: Playwright, base_url, insecure):
    """The admin API, logged in. Used to set up data and to check results."""
    request = playwright.request.new_context(base_url=base_url, ignore_https_errors=insecure)
    r = request.post("/api/auth/login", data={"password": PASSWORD})
    assert r.ok, r.text()
    yield AdminApi(request)
    request.dispose()


@pytest.fixture
def make_context(new_context):
    """Creates browser contexts (pytest-playwright records traces and videos for them) that fail
    the test if a native browser dialog appears. The dialog is dismissed so the page can't hang."""
    dialogs: list[str] = []

    def record(dialog) -> None:
        dialogs.append(f"{dialog.type}: {dialog.message}")
        dialog.dismiss()

    def make(**kwargs) -> BrowserContext:
        context = new_context(**kwargs)
        context.on("dialog", record)
        return context

    yield make
    assert not dialogs, f"native browser dialogs appeared (the app must use its own popups): {dialogs}"


def _logged_in(context: BrowserContext) -> Page:
    r = context.request.post("/api/auth/login", data={"password": PASSWORD})  # shares the context's cookies
    assert r.ok, r.text()
    return context.new_page()


@pytest.fixture
def visitor_page(make_context) -> Page:
    """A desktop browser with no login."""
    return make_context(**DESKTOP).new_page()


@pytest.fixture
def admin_page(make_context) -> Page:
    """A desktop browser logged in as the admin (through the API; test_login covers the form)."""
    return _logged_in(make_context(**DESKTOP))


@pytest.fixture
def phone_page(make_context) -> Page:
    """A phone-size touch browser with no login."""
    return make_context(**PHONE).new_page()


@pytest.fixture
def uid() -> str:
    """Short random text added to names, so tests never collide on shared data."""
    return uuid.uuid4().hex[:5]


@pytest.fixture
def artifacts(output_path) -> Path:
    """This test's folder for screenshots and downloads (kept as a CI artifact)."""
    path = Path(output_path)
    path.mkdir(parents=True, exist_ok=True)
    return path


@pytest.fixture
def sunday_mass(api: AdminApi, uid) -> Event:
    """An upcoming event with 10 songs, each with lyrics, a YouTube link and a chord sheet."""
    songs = [api.create_song(f"Song {n:02d} {uid}", n) for n in range(1, 11)]
    event = api.create_event(f"Sunday Mass {uid}")
    api.set_lineup(event, songs)
    return event

