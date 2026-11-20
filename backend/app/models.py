"""Database tables. See plans/db_design.md for the full explanation."""

import datetime as dt

from sqlalchemy import CheckConstraint, Index
from sqlmodel import Field, SQLModel


def utcnow() -> dt.datetime:
    return dt.datetime.now(dt.timezone.utc)


class Song(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    title: str = Field(index=True)
    author: str | None = None
    lyrics: str = ""
    youtube_url: str | None = None
    chord_file_path: str | None = None  # relative to the uploads folder
    chord_file_mime: str | None = None
    chord_file_name: str | None = None
    created_at: dt.datetime = Field(default_factory=utcnow)
    updated_at: dt.datetime = Field(default_factory=utcnow)


class Event(SQLModel, table=True):
    __table_args__ = (CheckConstraint("status IN ('draft', 'final')", name="ck_event_status"),)

    id: int | None = Field(default=None, primary_key=True)
    name: str
    event_type: str | None = None
    date: dt.date = Field(index=True)
    time: str | None = None
    location: str | None = None
    notes: str | None = None
    playlist_url: str | None = None
    status: str = "draft"
    created_at: dt.datetime = Field(default_factory=utcnow)
    updated_at: dt.datetime = Field(default_factory=utcnow)


class LineupItem(SQLModel, table=True):
    __tablename__ = "lineup_item"
    __table_args__ = (Index("ix_lineup_item_event_position", "event_id", "position"),)

    id: int | None = Field(default=None, primary_key=True)
    event_id: int = Field(foreign_key="event.id", ondelete="CASCADE")
    song_id: int = Field(foreign_key="song.id", ondelete="RESTRICT", index=True)
    position: int
    label: str | None = None
    youtube_url_override: str | None = None
    note: str | None = None


class Setting(SQLModel, table=True):
    key: str = Field(primary_key=True)
    value: str
