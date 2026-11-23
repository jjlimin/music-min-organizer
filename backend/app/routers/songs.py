import datetime as dt

from fastapi import APIRouter, Depends, File, HTTPException, Request, Response, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, field_validator
from sqlalchemy import func
from sqlmodel import Session, col, select

from ..db import get_session
from ..files import delete_stored_file, read_chord_upload, save_chord_file, stored_file_path
from ..models import Event, LineupItem, Song, utcnow
from ..validation import clean_text, clean_url

router = APIRouter(prefix="/songs", tags=["songs"])


class SongIn(BaseModel):
    title: str
    author: str | None = None
    lyrics: str = ""
    youtube_url: str | None = None

    @field_validator("title")
    @classmethod
    def _title(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("title is required")
        return v

    @field_validator("author")
    @classmethod
    def _author(cls, v: str | None) -> str | None:
        return clean_text(v)

    @field_validator("youtube_url")
    @classmethod
    def _url(cls, v: str | None) -> str | None:
        return clean_url(v)


class ChordFileOut(BaseModel):
    name: str
    mime: str


class SongOut(BaseModel):
    id: int
    title: str
    author: str | None
    lyrics: str
    youtube_url: str | None
    chord_file: ChordFileOut | None
    usage_count: int
    created_at: dt.datetime
    updated_at: dt.datetime


def song_out(song: Song, usage_count: int) -> SongOut:
    chord = (
        ChordFileOut(name=song.chord_file_name or "chords", mime=song.chord_file_mime or "")
        if song.chord_file_path
        else None
    )
    return SongOut(
        id=song.id,
        title=song.title,
        author=song.author,
        lyrics=song.lyrics,
        youtube_url=song.youtube_url,
        chord_file=chord,
        usage_count=usage_count,
        created_at=song.created_at,
        updated_at=song.updated_at,
    )


def _usage_counts(session: Session, song_ids: list[int]) -> dict[int, int]:
    if not song_ids:
        return {}
    rows = session.exec(
        select(LineupItem.song_id, func.count(col(LineupItem.event_id).distinct()))
        .where(col(LineupItem.song_id).in_(song_ids))
        .group_by(LineupItem.song_id)
    ).all()
    return dict(rows)


def get_song_or_404(session: Session, song_id: int) -> Song:
    song = session.get(Song, song_id)
    if song is None:
        raise HTTPException(status_code=404, detail="Song not found")
    return song


@router.get("", response_model=list[SongOut])
def list_songs(q: str | None = None, session: Session = Depends(get_session)):
    query = select(Song).order_by(func.lower(Song.title))
    if q and q.strip():
        query = query.where(func.lower(Song.title).contains(q.strip().lower()))
    songs = session.exec(query).all()
    counts = _usage_counts(session, [s.id for s in songs])
    return [song_out(s, counts.get(s.id, 0)) for s in songs]


@router.post("", response_model=SongOut, status_code=201)
def create_song(body: SongIn, session: Session = Depends(get_session)):
    song = Song(**body.model_dump())
    session.add(song)
    session.commit()
    session.refresh(song)
    return song_out(song, 0)


@router.get("/{song_id}", response_model=SongOut)
def get_song(song_id: int, session: Session = Depends(get_session)):
    song = get_song_or_404(session, song_id)
    return song_out(song, _usage_counts(session, [song_id]).get(song_id, 0))


@router.put("/{song_id}", response_model=SongOut)
def update_song(song_id: int, body: SongIn, session: Session = Depends(get_session)):
    song = get_song_or_404(session, song_id)
    for key, value in body.model_dump().items():
        setattr(song, key, value)
    song.updated_at = utcnow()
    session.add(song)
    session.commit()
    session.refresh(song)
    return song_out(song, _usage_counts(session, [song_id]).get(song_id, 0))


@router.delete("/{song_id}", status_code=204)
def delete_song(song_id: int, request: Request, session: Session = Depends(get_session)):
    """Delete the song everywhere: from the library and from every event lineup it is in."""
    song = get_song_or_404(session, song_id)
    events = session.exec(
        select(Event)
        .join(LineupItem, col(LineupItem.event_id) == Event.id)
        .where(LineupItem.song_id == song_id)
        .distinct()
    ).all()
    for event in events:
        items = session.exec(
            select(LineupItem).where(LineupItem.event_id == event.id).order_by(LineupItem.position)
        ).all()
        kept = [i for i in items if i.song_id != song_id]
        for item in items:
            if item.song_id == song_id:
                session.delete(item)
        session.flush()
        # Close the gap so the remaining songs are numbered 1..n again.
        for position, item in enumerate(kept, start=1):
            item.position = position
            session.add(item)
        event.updated_at = utcnow()
        session.add(event)
    chord_path = song.chord_file_path
    session.delete(song)
    session.commit()
    delete_stored_file(request.app.state.settings.uploads_dir, chord_path)
    return Response(status_code=204)


@router.put("/{song_id}/chord-file", response_model=SongOut)
async def upload_chord_file(
    song_id: int,
    request: Request,
    file: UploadFile = File(...),
    session: Session = Depends(get_session),
):
    song = get_song_or_404(session, song_id)
    data, mime, ext = await read_chord_upload(file)
    uploads_dir = request.app.state.settings.uploads_dir
    old_path = song.chord_file_path
    song.chord_file_path = save_chord_file(uploads_dir, song_id, data, ext)
    song.chord_file_mime = mime
    song.chord_file_name = (file.filename or f"chords.{ext}")[:200]
    song.updated_at = utcnow()
    session.add(song)
    session.commit()
    session.refresh(song)
    delete_stored_file(uploads_dir, old_path)
    return song_out(song, _usage_counts(session, [song_id]).get(song_id, 0))


@router.delete("/{song_id}/chord-file", response_model=SongOut)
def delete_chord_file(song_id: int, request: Request, session: Session = Depends(get_session)):
    song = get_song_or_404(session, song_id)
    old_path = song.chord_file_path
    song.chord_file_path = song.chord_file_mime = song.chord_file_name = None
    song.updated_at = utcnow()
    session.add(song)
    session.commit()
    session.refresh(song)
    delete_stored_file(request.app.state.settings.uploads_dir, old_path)
    return song_out(song, _usage_counts(session, [song_id]).get(song_id, 0))


def chord_file_response(request: Request, song: Song) -> FileResponse:
    if not song.chord_file_path:
        raise HTTPException(status_code=404, detail="This song has no chord sheet")
    path = stored_file_path(request.app.state.settings.uploads_dir, song.chord_file_path)
    return FileResponse(
        path,
        media_type=song.chord_file_mime,
        filename=song.chord_file_name,
        content_disposition_type="inline",
    )


@router.get("/{song_id}/chord-file")
def get_chord_file(song_id: int, request: Request, session: Session = Depends(get_session)):
    return chord_file_response(request, get_song_or_404(session, song_id))
