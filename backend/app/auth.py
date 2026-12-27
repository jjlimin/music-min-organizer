import math
import secrets
import threading
import time
from collections.abc import Callable

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from itsdangerous import BadSignature, URLSafeTimedSerializer
from pydantic import BaseModel

COOKIE_NAME = "mmo_admin"
SESSION_MAX_AGE = 30 * 24 * 3600  # 30 days

MAX_FAILED_LOGINS = 5
LOGIN_WINDOW_SECONDS = 15 * 60
# Above this many tracked addresses, expired entries are swept so memory stays bounded.
_SWEEP_THRESHOLD = 10_000


class LoginLimiter:
    """Counts failed logins per client address and blocks after too many in a time window.

    Kept in memory: the app runs as a single process, and a restart clearing the
    counts is acceptable. Behind a proxy (or Docker's port forwarding) every visitor
    can share one address, so the limit then applies to everyone together.
    """

    def __init__(
        self,
        max_failures: int = MAX_FAILED_LOGINS,
        window_seconds: float = LOGIN_WINDOW_SECONDS,
        clock: Callable[[], float] = time.monotonic,
    ):
        self.max_failures = max_failures
        self.window_seconds = window_seconds
        self.clock = clock
        self._failures: dict[str, list[float]] = {}
        self._lock = threading.Lock()

    def _recent(self, key: str, now: float) -> list[float]:
        """Failures for `key` still inside the window. Drops older ones. Caller holds the lock."""
        times = [t for t in self._failures.get(key, []) if now - t < self.window_seconds]
        if times:
            self._failures[key] = times
        else:
            self._failures.pop(key, None)
        return times

    def retry_after(self, key: str) -> int:
        """Seconds until `key` may try again, or 0 if it isn't blocked."""
        with self._lock:
            now = self.clock()
            times = self._recent(key, now)
            if len(times) < self.max_failures:
                return 0
            return max(1, math.ceil(times[0] + self.window_seconds - now))

    def record_failure(self, key: str) -> None:
        with self._lock:
            now = self.clock()
            if len(self._failures) > _SWEEP_THRESHOLD:
                for other in list(self._failures):
                    self._recent(other, now)
            self._recent(key, now)
            self._failures.setdefault(key, []).append(now)

    def reset(self, key: str) -> None:
        with self._lock:
            self._failures.pop(key, None)


def _serializer(request: Request) -> URLSafeTimedSerializer:
    return URLSafeTimedSerializer(request.app.state.settings.session_secret, salt="admin-session")


def require_admin(request: Request) -> None:
    token = request.cookies.get(COOKIE_NAME)
    if not token:
        raise HTTPException(status_code=401, detail="Not logged in")
    try:
        _serializer(request).loads(token, max_age=SESSION_MAX_AGE)
    except BadSignature:
        raise HTTPException(status_code=401, detail="Session expired, please log in again") from None


class LoginIn(BaseModel):
    password: str


router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/login")
def login(body: LoginIn, request: Request, response: Response):
    limiter: LoginLimiter = request.app.state.login_limiter
    client = request.client.host if request.client else "unknown"
    wait = limiter.retry_after(client)
    if wait:
        minutes = math.ceil(wait / 60)
        raise HTTPException(
            status_code=429,
            detail=f"Too many wrong passwords. Try again in {minutes} minute{'s' if minutes != 1 else ''}.",
            headers={"Retry-After": str(wait)},
        )
    settings = request.app.state.settings
    if not secrets.compare_digest(body.password.encode(), settings.admin_password.encode()):
        limiter.record_failure(client)
        raise HTTPException(status_code=401, detail="Wrong password")
    limiter.reset(client)
    token = _serializer(request).dumps({"admin": True})
    response.set_cookie(
        COOKIE_NAME,
        token,
        max_age=SESSION_MAX_AGE,
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
        path="/",
    )
    return {"admin": True}


@router.post("/logout")
def logout(request: Request, response: Response):
    response.delete_cookie(
        COOKIE_NAME, path="/", httponly=True, samesite="lax", secure=request.app.state.settings.cookie_secure
    )
    return {"admin": False}


@router.get("/me", dependencies=[Depends(require_admin)])
def me():
    return {"admin": True}
