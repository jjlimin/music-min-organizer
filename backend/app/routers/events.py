import datetime as dt

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, field_validator
from sqlmodel import Session, col, delete, select

from ..db import get_session
from ..models import Event, LineupItem, Song, utcnow
from ..schemas import EventIn, EventOut, EventSummary, LineupItemIn, event_out, event_summaries

router = APIRouter(tags=["events"])

BUILTIN_EVENT_TYPES = ["Mass", "Conference", "Worship Night", "Prayer Meeting", "Retreat", "Wedding", "Funeral"]
BUILTIN_LABELS = [
    # Mass parts
    "Entrance", "Gloria", "Responsorial Psalm", "Gospel Acclamation", "Offertory", "Holy",
    "Memorial Acclamation", "Amen", "Lamb of God", "Communion", "Recessional",
    # Worship sets
    "Opening", "Praise", "Worship", "Morning Worship", "Closing",
]  # fmt: skip


def get_event_or_404(session: Session, event_id: int) -> Event:
    event = session.get(Event, event_id)
    if event is None:
        raise HTTPException(status_code=404, detail="Event not found")
    return event


def replace_lineup(session: Session, event: Event, items: list[LineupItemIn]) -> None:
    """Replace an event's whole lineup; positions become 1..n in the given order."""
    song_ids = {i.song_id for i in items}
    if song_ids:
        found = set(session.exec(select(Song.id).where(col(Song.id).in_(song_ids))).all())
        missing = song_ids - found
        if missing:
            raise HTTPException(status_code=422, detail=f"Unknown song id(s): {sorted(missing)}")
    session.exec(delete(LineupItem).where(col(LineupItem.event_id) == event.id))
    for position, item in enumerate(items, start=1):
        session.add(LineupItem(event_id=event.id, position=position, **item.model_dump()))
    event.updated_at = utcnow()
    session.add(event)


@router.get("/events", response_model=list[EventSummary])
def list_events(session: Session = Depends(get_session)):
    events = session.exec(select(Event).order_by(Event.date, Event.time, Event.id)).all()
    return event_summaries(session, list(events))


@router.post("/events", response_model=EventOut, status_code=201)
def create_event(body: EventIn, session: Session = Depends(get_session)):
    event = Event(**body.model_dump())
    session.add(event)
    session.commit()
    session.refresh(event)
    return event_out(session, event)


@router.get("/events/{event_id}", response_model=EventOut)
def get_event(event_id: int, session: Session = Depends(get_session)):
    return event_out(session, get_event_or_404(session, event_id))


@router.put("/events/{event_id}", response_model=EventOut)
def update_event(event_id: int, body: EventIn, session: Session = Depends(get_session)):
    event = get_event_or_404(session, event_id)
    for key, value in body.model_dump().items():
        setattr(event, key, value)
    event.updated_at = utcnow()
    session.add(event)
    session.commit()
    session.refresh(event)
    return event_out(session, event)


@router.delete("/events/{event_id}", status_code=204)
def delete_event(event_id: int, session: Session = Depends(get_session)):
    session.delete(get_event_or_404(session, event_id))
    session.commit()
    return Response(status_code=204)


@router.put("/events/{event_id}/lineup", response_model=EventOut)
def put_lineup(event_id: int, items: list[LineupItemIn], session: Session = Depends(get_session)):
    event = get_event_or_404(session, event_id)
    replace_lineup(session, event, items)
    session.commit()
    session.refresh(event)
    return event_out(session, event)


def _merge(builtin: list[str], used: list[str | None]) -> list[str]:
    seen: set[str] = set()
    result: list[str] = []
    for value in [*builtin, *sorted((u for u in used if u), key=str.lower)]:
        if value.lower() not in seen:
            seen.add(value.lower())
            result.append(value)
    return result


@router.get("/suggestions")
def suggestions(session: Session = Depends(get_session)):
    used_types = session.exec(select(Event.event_type).distinct()).all()
    used_labels = session.exec(select(LineupItem.label).distinct()).all()
    return {
        "event_types": _merge(BUILTIN_EVENT_TYPES, list(used_types)),
        "labels": _merge(BUILTIN_LABELS, list(used_labels)),
    }


class DuplicateIn(BaseModel):
    name: str
    date: dt.date

    @field_validator("name")
    @classmethod
    def _name(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("name is required")
        return v


@router.post("/events/{event_id}/duplicate", response_model=EventOut, status_code=201)
def duplicate_event(event_id: int, body: DuplicateIn, session: Session = Depends(get_session)):
    """Copy an event and its whole lineup. Songs are shared, not copied. The copy starts as a draft."""
    original = get_event_or_404(session, event_id)
    copy = Event(
        name=body.name,
        date=body.date,
        event_type=original.event_type,
        time=original.time,
        location=original.location,
        notes=original.notes,
        playlist_url=original.playlist_url,
        status="draft",
    )
    session.add(copy)
    session.flush()
    items = session.exec(
        select(LineupItem).where(LineupItem.event_id == event_id).order_by(LineupItem.position)
    ).all()
    for item in items:
        session.add(
            LineupItem(
                event_id=copy.id,
                song_id=item.song_id,
                position=item.position,
                label=item.label,
                youtube_url_override=item.youtube_url_override,
                note=item.note,
            )
        )
    session.commit()
    session.refresh(copy)
    return event_out(session, copy)
