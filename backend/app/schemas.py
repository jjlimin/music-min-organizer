"""Shapes of event/lineup data sent to the frontend (admin and team views)."""

import datetime as dt
from typing import Literal

from pydantic import BaseModel, field_validator
from sqlalchemy import func
from sqlmodel import Session, col, select

from .models import Event, LineupItem, Song
from .validation import clean_text, clean_url


class EventIn(BaseModel):
    name: str
    event_type: str | None = None
    date: dt.date
    time: str | None = None
    location: str | None = None
    notes: str | None = None
    playlist_url: str | None = None
    status: Literal["draft", "final"] = "draft"

    @field_validator("name")
    @classmethod
    def _name(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("name is required")
        return v

    @field_validator("event_type", "time", "location", "notes")
    @classmethod
    def _text(cls, v: str | None) -> str | None:
        return clean_text(v)

    @field_validator("playlist_url")
    @classmethod
    def _url(cls, v: str | None) -> str | None:
        return clean_url(v)


class LineupItemIn(BaseModel):
    song_id: int
    label: str | None = None
    youtube_url_override: str | None = None
    note: str | None = None

    @field_validator("label", "note")
    @classmethod
    def _text(cls, v: str | None) -> str | None:
        return clean_text(v)

    @field_validator("youtube_url_override")
    @classmethod
    def _url(cls, v: str | None) -> str | None:
        return clean_url(v)


class ChordFileInfo(BaseModel):
    name: str
    mime: str


class SongSummary(BaseModel):
    id: int
    title: str
    author: str | None
    lyrics: str
    youtube_url: str | None
    chord_file: ChordFileInfo | None


class LineupItemOut(BaseModel):
    id: int
    position: int
    label: str | None
    youtube_url_override: str | None
    note: str | None
    video_url: str | None  # override if set, else the song's default
    song: SongSummary


class EventSummary(BaseModel):
    id: int
    name: str
    event_type: str | None
    date: dt.date
    time: str | None
    location: str | None
    status: str
    item_count: int


class EventOut(EventSummary):
    notes: str | None
    playlist_url: str | None
    created_at: dt.datetime
    updated_at: dt.datetime
    lineup: list[LineupItemOut]


def song_summary(song: Song) -> SongSummary:
    chord = (
        ChordFileInfo(name=song.chord_file_name or "chords", mime=song.chord_file_mime or "")
        if song.chord_file_path
        else None
    )
    return SongSummary(
        id=song.id,
        title=song.title,
        author=song.author,
        lyrics=song.lyrics,
        youtube_url=song.youtube_url,
        chord_file=chord,
    )


def load_lineup(session: Session, event_id: int) -> list[tuple[LineupItem, Song]]:
    return list(
        session.exec(
            select(LineupItem, Song)
            .join(Song, col(Song.id) == LineupItem.song_id)
            .where(LineupItem.event_id == event_id)
            .order_by(LineupItem.position)
        ).all()
    )


def event_out(session: Session, event: Event) -> EventOut:
    rows = load_lineup(session, event.id)
    lineup = [
        LineupItemOut(
            id=item.id,
            position=item.position,
            label=item.label,
            youtube_url_override=item.youtube_url_override,
            note=item.note,
            video_url=item.youtube_url_override or song.youtube_url,
            song=song_summary(song),
        )
        for item, song in rows
    ]
    return EventOut(
        id=event.id,
        name=event.name,
        event_type=event.event_type,
        date=event.date,
        time=event.time,
        location=event.location,
        status=event.status,
        item_count=len(lineup),
        notes=event.notes,
        playlist_url=event.playlist_url,
        created_at=event.created_at,
        updated_at=event.updated_at,
        lineup=lineup,
    )


def event_summaries(session: Session, events: list[Event]) -> list[EventSummary]:
    ids = [e.id for e in events]
    counts: dict[int, int] = {}
    if ids:
        counts = dict(
            session.exec(
                select(LineupItem.event_id, func.count())
                .where(col(LineupItem.event_id).in_(ids))
                .group_by(LineupItem.event_id)
            ).all()
        )
    return [
        EventSummary(
            id=e.id,
            name=e.name,
            event_type=e.event_type,
            date=e.date,
            time=e.time,
            location=e.location,
            status=e.status,
            item_count=counts.get(e.id, 0),
        )
        for e in events
    ]
