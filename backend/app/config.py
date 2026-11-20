import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

PROJECT_ROOT = Path(__file__).resolve().parents[2]


@dataclass
class Settings:
    data_dir: Path
    admin_password: str
    session_secret: str
    # Built React app to serve (frontend/dist). None = API only (dev mode uses Vite instead).
    frontend_dir: Path | None = None

    @property
    def db_path(self) -> Path:
        return self.data_dir / "app.db"

    @property
    def uploads_dir(self) -> Path:
        return self.data_dir / "uploads"


def load_settings() -> Settings:
    load_dotenv(PROJECT_ROOT / ".env")
    password = os.environ.get("ADMIN_PASSWORD", "")
    secret = os.environ.get("SESSION_SECRET", "")
    if not password or not secret:
        raise RuntimeError(
            "ADMIN_PASSWORD and SESSION_SECRET must be set. Copy .env.example to .env and fill them in."
        )
    data_dir = Path(os.environ.get("DATA_DIR", "data"))
    if not data_dir.is_absolute():
        data_dir = PROJECT_ROOT / data_dir
    frontend_dir = PROJECT_ROOT / "frontend" / "dist"
    return Settings(
        data_dir=data_dir,
        admin_password=password,
        session_secret=secret,
        frontend_dir=frontend_dir if (frontend_dir / "index.html").is_file() else None,
    )
