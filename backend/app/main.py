"""App entry point.

Run with: uvicorn app.main:create_app --factory --port 8000
If frontend/dist exists (after `npm run build`), the app is served on the same port.
"""

import os
from pathlib import Path

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Request
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from . import auth
from .config import Settings, load_settings
from .db import init_db, make_engine
from .routers import events, exports, songs, team

# Added to every response.
SECURITY_HEADERS = {
    # Other sites may not show the app in a frame (stops click-tricking the admin).
    # SAMEORIGIN, not DENY: the app shows its own chord sheet PDFs in an <object>.
    "X-Frame-Options": "SAMEORIGIN",
    # Browsers must trust the declared file type instead of guessing it.
    "X-Content-Type-Options": "nosniff",
    # Other sites only learn the origin, never the path (which holds the team token).
    # Not "no-referrer": some services (such as YouTube embeds) expect the origin.
    "Referrer-Policy": "strict-origin-when-cross-origin",
}


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or load_settings()
    settings.uploads_dir.mkdir(parents=True, exist_ok=True)

    engine = make_engine(settings.db_path)
    init_db(engine)

    docs = settings.api_docs
    app = FastAPI(
        title="Music Ministry Organizer",
        docs_url="/docs" if docs else None,
        redoc_url="/redoc" if docs else None,
        openapi_url="/openapi.json" if docs else None,
    )
    app.state.settings = settings
    app.state.engine = engine
    app.state.login_limiter = auth.LoginLimiter()

    @app.middleware("http")
    async def security_headers(request: Request, call_next):
        response = await call_next(request)
        for name, value in SECURITY_HEADERS.items():
            response.headers.setdefault(name, value)
        return response

    @app.get("/api/health", include_in_schema=False)
    def health():
        # APP_VERSION is the git commit the Docker image was built from (set in the Dockerfile).
        # The deploy pipeline checks it to confirm the new version is the one answering.
        return {"ok": True, "version": os.environ.get("APP_VERSION", "dev")}

    app.include_router(auth.router)

    # Everything under /api/admin requires the admin login cookie.
    # Sub-routers must be added before `admin` is included in the app.
    admin = APIRouter(prefix="/api/admin", dependencies=[Depends(auth.require_admin)])
    admin.include_router(songs.router)
    admin.include_router(events.router)
    admin.include_router(team.admin_router)
    admin.include_router(exports.router)
    app.include_router(admin)

    # Read-only team API: no login, secret token in the URL.
    app.include_router(team.team_router)

    if settings.frontend_dir:
        serve_frontend(app, settings.frontend_dir)

    return app


def serve_frontend(app: FastAPI, dist: Path) -> None:
    """Serve the built React app; unknown paths get index.html so client-side routes work."""
    dist = dist.resolve()
    app.mount("/assets", StaticFiles(directory=dist / "assets"), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="Not found")
        candidate = (dist / full_path).resolve()
        if full_path and candidate.is_file() and dist in candidate.parents and candidate.name != "index.html":
            return FileResponse(candidate)
        # index.html names the current JS/CSS bundle, so the browser must re-check it on every
        # load; otherwise an update only shows after a hard refresh. Files in /assets/ get a
        # new name each build and can stay cached.
        return FileResponse(dist / "index.html", headers={"Cache-Control": "no-cache"})
