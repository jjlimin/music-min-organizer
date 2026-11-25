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
    # Send the login cookie only over HTTPS. Turn on once the app is served with HTTPS.
    cookie_secure: bool = False
    # Serve the interactive API docs (/docs, /redoc, /openapi.json). Off by default.
    api_docs: bool = False

    @property
    def db_path(self) -> Path:
        return self.data_dir / "app.db"

    @property
    def uploads_dir(self) -> Path:
        return self.data_dir / "uploads"


MIN_PASSWORD_LENGTH = 12
MIN_SECRET_LENGTH = 32
# The placeholder values shipped in .env.example. Anyone who has read the repo knows them.
EXAMPLE_PASSWORD = "change-me"
EXAMPLE_SECRET = "replace-with-a-long-random-string"


def check_secrets(password: str, secret: str) -> None:
    """Refuse missing, example or too-short values for ADMIN_PASSWORD and SESSION_SECRET."""
    if not password or not secret:
        raise RuntimeError(
            "ADMIN_PASSWORD and SESSION_SECRET must be set. Copy .env.example to .env and fill them in."
        )
    if password == EXAMPLE_PASSWORD or len(password) < MIN_PASSWORD_LENGTH:
        raise RuntimeError(
            f"ADMIN_PASSWORD is too weak. Use at least {MIN_PASSWORD_LENGTH} characters, "
            "and not the example value from .env.example."
        )
    if secret == EXAMPLE_SECRET or len(secret) < MIN_SECRET_LENGTH:
        raise RuntimeError(
            f"SESSION_SECRET is too weak. Use at least {MIN_SECRET_LENGTH} random characters. Generate one with: "
            'python -c "import secrets; print(secrets.token_urlsafe(32))"'
        )


def env_flag(name: str) -> bool:
    return os.environ.get(name, "").strip().lower() in ("1", "true", "yes", "on")


def load_settings() -> Settings:
    load_dotenv(PROJECT_ROOT / ".env")
    password = os.environ.get("ADMIN_PASSWORD", "")
    secret = os.environ.get("SESSION_SECRET", "")
    check_secrets(password, secret)
    data_dir = Path(os.environ.get("DATA_DIR", "data"))
    if not data_dir.is_absolute():
        data_dir = PROJECT_ROOT / data_dir
    frontend_dir = PROJECT_ROOT / "frontend" / "dist"
    return Settings(
        data_dir=data_dir,
        admin_password=password,
        session_secret=secret,
        frontend_dir=frontend_dir if (frontend_dir / "index.html").is_file() else None,
        cookie_secure=env_flag("COOKIE_SECURE"),
        api_docs=env_flag("API_DOCS"),
    )
