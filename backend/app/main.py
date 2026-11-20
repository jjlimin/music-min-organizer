"""App entry point. Run with: uvicorn app.main:create_app --factory --reload"""

from fastapi import APIRouter, Depends, FastAPI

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

    return app
