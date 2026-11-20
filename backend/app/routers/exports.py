import re

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlmodel import Session

from ..db import get_session
from ..exports.slides import SlideSong, build_pptx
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
