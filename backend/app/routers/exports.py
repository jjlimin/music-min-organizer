import re

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlmodel import Session

from ..db import get_session
from ..exports.chords import build_chord_packet
from ..exports.slides import SlideSong, build_pptx
from ..files import stored_file_path
from ..models import Event
from ..schemas import load_lineup
from .events import get_event_or_404

router = APIRouter(prefix="/events/{event_id}/export", tags=["exports"])

PPTX_MIME = "application/vnd.openxmlformats-officedocument.presentationml.presentation"


def export_filename(event: Event, suffix: str) -> str:
    safe = re.sub(r"[^A-Za-z0-9._-]+", "-", event.name).strip("-") or "event"
    return f"{event.date.isoformat()}_{safe}_{suffix}"


def download(content: bytes, media_type: str, filename: str) -> Response:
    return Response(
        content=content,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/slides.pptx")
def export_slides(event_id: int, session: Session = Depends(get_session)):
    event = get_event_or_404(session, event_id)
    rows = load_lineup(session, event_id)
    if not rows:
        raise HTTPException(status_code=400, detail="Add songs to the lineup before exporting slides.")
    songs = [SlideSong(label=item.label, title=song.title, lyrics=song.lyrics) for item, song in rows]
    return download(build_pptx(songs), PPTX_MIME, export_filename(event, "slides.pptx"))


def _chord_plan(session: Session, event_id: int):
    """Split the lineup into songs whose chord sheet goes in the packet and songs without one.

    A song used twice is included once, at its first position.
    """
    included, missing, seen = [], [], set()
    for item, song in load_lineup(session, event_id):
        if song.id in seen:
            continue
        seen.add(song.id)
        entry = {"position": item.position, "label": item.label, "title": song.title}
        (included if song.chord_file_path else missing).append((entry, song))
    return included, missing


def chord_check(session: Session, event_id: int) -> dict:
    """Which lineup songs the chord packet will include and which it leaves out (no chord sheet)."""
    get_event_or_404(session, event_id)
    included, missing = _chord_plan(session, event_id)
    return {"included": [e for e, _ in included], "missing": [e for e, _ in missing]}


def chord_packet_response(session: Session, event_id: int, request: Request) -> Response:
    """The event's chord packet PDF as a download (shared by the admin and team routes)."""
    event = get_event_or_404(session, event_id)
    included, _ = _chord_plan(session, event_id)
    if not included:
        raise HTTPException(status_code=400, detail="None of the songs in this lineup has a chord sheet yet.")
    uploads = request.app.state.settings.uploads_dir
    files = [(stored_file_path(uploads, song.chord_file_path), song.chord_file_mime) for _, song in included]
    return download(build_chord_packet(files), "application/pdf", export_filename(event, "chords.pdf"))


@router.get("/chords/check")
def check_chords(event_id: int, session: Session = Depends(get_session)):
    return chord_check(session, event_id)


@router.get("/chords.pdf")
def export_chords(event_id: int, request: Request, session: Session = Depends(get_session)):
    return chord_packet_response(session, event_id, request)
