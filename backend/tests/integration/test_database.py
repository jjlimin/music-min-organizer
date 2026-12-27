"""Tables, constraints, cascades and persistence of the SQLite database."""

import datetime as dt

import pytest
from sqlalchemy import inspect
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, select

from app.main import create_app
from app.models import Event, LineupItem, Song


def test_creates_data_dir_and_tables(app, settings):
    assert settings.db_path.exists()
    assert settings.uploads_dir.is_dir()
    tables = set(inspect(app.state.engine).get_table_names())
    assert {"song", "event", "lineup_item", "setting"} <= tables


def _seed(session: Session) -> tuple[Event, Song]:
    song = Song(title="Here I Am, Lord")
    event = Event(name="Sunday Mass", date=dt.date(2026, 11, 23))
    session.add(song)
    session.add(event)
    session.commit()
    session.add(LineupItem(event_id=event.id, song_id=song.id, position=1, label="Entrance"))
    session.commit()
    return event, song


def test_deleting_event_cascades_to_lineup(app):
    with Session(app.state.engine) as s:
        event, song = _seed(s)
        s.delete(event)
        s.commit()
        assert s.exec(select(LineupItem)).all() == []
        assert s.get(Song, song.id) is not None


def test_deleting_used_song_is_blocked(app):
    with Session(app.state.engine) as s:
        _, song = _seed(s)
        s.delete(song)
        with pytest.raises(IntegrityError):
            s.commit()


def test_invalid_status_rejected(app):
    with Session(app.state.engine) as s:
        s.add(Event(name="X", date=dt.date(2026, 1, 1), status="maybe"))
        with pytest.raises(IntegrityError):
            s.commit()


def test_data_persists_across_restart(settings):
    app1 = create_app(settings)
    with Session(app1.state.engine) as s:
        s.add(Song(title="Persisted"))
        s.commit()
    app1.state.engine.dispose()

    app2 = create_app(settings)
    with Session(app2.state.engine) as s:
        assert s.exec(select(Song)).one().title == "Persisted"
    app2.state.engine.dispose()
