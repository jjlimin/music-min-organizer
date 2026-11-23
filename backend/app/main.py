"""App entry point.

Run with: uvicorn app.main:create_app --factory --port 8000
If frontend/dist exists (after `npm run build`), the app is served on the same port.
"""

from pathlib import Path

from fastapi import APIRouter, Depends, FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from . import auth
from .config import Settings, load_settings
from .db import init_db, make_engine
from .routers import events, exports, songs, team


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or load_settings()
    settings.uploads_dir.mkdir(parents=True, exist_ok=True)

    engine = make_engine(settings.db_path)
    init_db(engine)

    app = FastAPI(title="Music Ministry Organizer")
    app.state.settings = settings
    app.state.engine = engine

    @app.get("/api/health", include_in_schema=False)
    def health():
        return {"ok": True}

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
