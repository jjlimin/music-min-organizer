"""App entry point. Run with: uvicorn app.main:create_app --factory --reload"""

from fastapi import APIRouter, Depends, FastAPI

from . import auth
from .config import Settings, load_settings
from .db import init_db, make_engine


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
    admin = APIRouter(prefix="/api/admin", dependencies=[Depends(auth.require_admin)])
    app.include_router(admin)

    return app
