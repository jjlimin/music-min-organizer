"""Team share link: admin endpoints to view/regenerate it, and the read-only team API."""

import os
import secrets
import socket

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlmodel import Session, select

from ..db import get_session
from ..models import Event, Setting, Song
from ..schemas import EventOut, EventSummary, event_out, event_summaries
from .exports import chord_check, chord_packet_response
from .songs import SongOut, chord_file_response, get_song, list_songs

TOKEN_KEY = "team_token"


def _new_token() -> str:
    return secrets.token_urlsafe(32)


def get_or_create_token(session: Session) -> str:
    setting = session.get(Setting, TOKEN_KEY)
    if setting is None:
        setting = Setting(key=TOKEN_KEY, value=_new_token())
        session.add(setting)
        session.commit()
    return setting.value


def _lan_addresses() -> list[str]:
    """IPv4 addresses of this computer that phones on the same Wi-Fi may reach.

    LAN_ADDRESSES (comma-separated) overrides detection. Inside Docker the container
    only sees its own internal address, so nothing is guessed there.
    """
    configured = os.environ.get("LAN_ADDRESSES", "").strip()
    if configured:
        return [a.strip() for a in configured.split(",") if a.strip()]
    if os.environ.get("RUNNING_IN_DOCKER"):
        return []
    addresses: set[str] = set()
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ip = info[4][0]
            if not ip.startswith("127."):
                addresses.add(ip)
    except OSError:
        pass
    return sorted(addresses)


# ---- Admin side (mounted under /api/admin) ----

admin_router = APIRouter(tags=["team link"])


@admin_router.get("/team-link")
def get_team_link(session: Session = Depends(get_session)):
    return {"token": get_or_create_token(session), "lan_addresses": _lan_addresses()}


@admin_router.post("/team-link/regenerate")
def regenerate_team_link(session: Session = Depends(get_session)):
    setting = session.get(Setting, TOKEN_KEY) or Setting(key=TOKEN_KEY, value="")
    setting.value = _new_token()
    session.add(setting)
    session.commit()
    return {"token": setting.value, "lan_addresses": _lan_addresses()}


# ---- Team side: read-only, no login, token in the URL ----


def require_team_token(token: str, session: Session = Depends(get_session)) -> None:
    current = session.get(Setting, TOKEN_KEY)
    if current is None or not secrets.compare_digest(token.encode(), current.value.encode()):
        raise HTTPException(status_code=404, detail="This team link is not valid")


team_router = APIRouter(
    prefix="/api/team/{token}", tags=["team"], dependencies=[Depends(require_team_token)]
)


@team_router.get("/events", response_model=list[EventSummary])
def team_events(session: Session = Depends(get_session)):
    events = session.exec(select(Event).order_by(Event.date, Event.time, Event.id)).all()
    return event_summaries(session, list(events))


@team_router.get("/events/{event_id}", response_model=EventOut)
def team_event(event_id: int, session: Session = Depends(get_session)):
    event = session.get(Event, event_id)
    if event is None:
        raise HTTPException(status_code=404, detail="Event not found")
    return event_out(session, event)


@team_router.get("/events/{event_id}/chords/check")
def team_check_chords(event_id: int, session: Session = Depends(get_session)):
    return chord_check(session, event_id)


@team_router.get("/events/{event_id}/chords.pdf")
def team_export_chords(event_id: int, request: Request, session: Session = Depends(get_session)):
    """Same chord packet the admin downloads: only chord sheets members can already open one by one."""
    return chord_packet_response(session, event_id, request)


@team_router.get("/songs", response_model=list[SongOut])
def team_songs(session: Session = Depends(get_session)):
    """The song library, read-only (members can browse lyrics and chords outside an event)."""
    return list_songs(None, session)


@team_router.get("/songs/{song_id}", response_model=SongOut)
def team_song(song_id: int, session: Session = Depends(get_session)):
    return get_song(song_id, session)


@team_router.get("/songs/{song_id}/chord-file")
def team_chord_file(song_id: int, request: Request, session: Session = Depends(get_session)):
    song = session.get(Song, song_id)
    if song is None:
        raise HTTPException(status_code=404, detail="Song not found")
    return chord_file_response(request, song)
