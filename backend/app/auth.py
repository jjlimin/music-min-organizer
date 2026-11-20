import secrets

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from itsdangerous import BadSignature, URLSafeTimedSerializer
from pydantic import BaseModel

COOKIE_NAME = "mmo_admin"
SESSION_MAX_AGE = 30 * 24 * 3600  # 30 days


def _serializer(request: Request) -> URLSafeTimedSerializer:
    return URLSafeTimedSerializer(request.app.state.settings.session_secret, salt="admin-session")


def require_admin(request: Request) -> None:
    token = request.cookies.get(COOKIE_NAME)
    if not token:
        raise HTTPException(status_code=401, detail="Not logged in")
    try:
        _serializer(request).loads(token, max_age=SESSION_MAX_AGE)
    except BadSignature:
        raise HTTPException(status_code=401, detail="Session expired, please log in again")


class LoginIn(BaseModel):
    password: str


router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/login")
def login(body: LoginIn, request: Request, response: Response):
    expected = request.app.state.settings.admin_password
    if not secrets.compare_digest(body.password.encode(), expected.encode()):
        raise HTTPException(status_code=401, detail="Wrong password")
    token = _serializer(request).dumps({"admin": True})
    response.set_cookie(
        COOKIE_NAME, token, max_age=SESSION_MAX_AGE, httponly=True, samesite="lax", path="/"
    )
    return {"admin": True}


@router.post("/logout")
def logout(response: Response):
    response.delete_cookie(COOKIE_NAME, path="/")
    return {"admin": False}


@router.get("/me", dependencies=[Depends(require_admin)])
def me():
    return {"admin": True}
