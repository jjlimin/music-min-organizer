"""Chord sheet uploads: type detection, validation and storage in data/uploads/."""

import secrets
from io import BytesIO
from pathlib import Path

from fastapi import HTTPException, UploadFile
from PIL import Image
from pypdf import PdfReader

MAX_UPLOAD_BYTES = 20 * 1024 * 1024

# (mime type, file extension) keyed by what the file content starts with.
_SIGNATURES = [
    (b"%PDF-", ("application/pdf", "pdf")),
    (b"\x89PNG\r\n\x1a\n", ("image/png", "png")),
    (b"\xff\xd8\xff", ("image/jpeg", "jpg")),
]


def sniff_type(data: bytes) -> tuple[str, str] | None:
    for signature, kind in _SIGNATURES:
        if data.startswith(signature):
            return kind
    return None


def _check_readable(data: bytes, mime: str) -> None:
    try:
        if mime == "application/pdf":
            if len(PdfReader(BytesIO(data)).pages) == 0:
                raise ValueError("PDF has no pages")
        else:
            with Image.open(BytesIO(data)) as img:
                img.verify()
    except Exception:
        raise HTTPException(status_code=400, detail="The file looks damaged and can't be opened.") from None


async def read_chord_upload(upload: UploadFile) -> tuple[bytes, str, str]:
    """Read and validate an uploaded chord sheet. Returns (data, mime, extension)."""
    data = await upload.read(MAX_UPLOAD_BYTES + 1)
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="File is too big. The limit is 20 MB.")
    kind = sniff_type(data)
    if kind is None:
        raise HTTPException(status_code=415, detail="Only PDF, PNG or JPG files are allowed.")
    mime, ext = kind
    _check_readable(data, mime)
    return data, mime, ext


def save_chord_file(uploads_dir: Path, song_id: int, data: bytes, ext: str) -> str:
    name = f"song-{song_id}-{secrets.token_hex(4)}.{ext}"
    (uploads_dir / name).write_bytes(data)
    return name


def delete_stored_file(uploads_dir: Path, name: str | None) -> None:
    if name:
        (uploads_dir / name).unlink(missing_ok=True)


def stored_file_path(uploads_dir: Path, name: str) -> Path:
    path = (uploads_dir / name).resolve()
    if path.parent != uploads_dir.resolve() or not path.is_file():
        raise HTTPException(status_code=404, detail="File not found")
    return path
