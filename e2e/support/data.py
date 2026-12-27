"""Test data: realistic lyrics, real chord sheet files, and the Mass part labels."""

import datetime as dt
import os
from io import BytesIO
from pathlib import Path

from PIL import Image
from pypdf import PdfWriter

# Admin password of the server under test.
PASSWORD = os.environ.get("E2E_PASSWORD", "e2e-password")

LABELS = [
    "Entrance", "Gloria", "Responsorial Psalm", "Gospel Acclamation", "Offertory",
    "Holy", "Memorial Acclamation", "Lamb of God", "Communion", "Recessional",
]  # fmt: skip


def next_sunday() -> dt.date:
    today = dt.date.today()
    return today + dt.timedelta(days=(6 - today.weekday()) or 7)


def lyrics_for(n: int) -> str:
    """Typical hymn: 3 verses + refrain, 4 lines each (about 20 lines)."""

    def verse(v: int) -> str:
        return "\n".join(f"Verse {v}, line {i}: song {n} sings of grace" for i in range(1, 5))

    refrain = "\n".join(f"Refrain {i}: Alleluia, praise the Lord" for i in range(1, 5))
    return "\n\n".join([verse(1), refrain, verse(2), refrain, verse(3)])


def chunks(text: str) -> int:
    """Slides one song's lyrics become (blank lines split slides)."""
    return len([c for c in text.split("\n\n") if c.strip()])


def video_for(n: int) -> str:
    return f"https://www.youtube.com/watch?v=song{n}"


def chord_file(n: int) -> tuple[str, bytes, str, int]:
    """Alternates a PDF (1 or 2 pages), a transparent PNG screenshot and a JPG photo.
    Returns (file name, bytes, MIME type, pages)."""
    buf = BytesIO()
    kind = n % 3
    if kind == 0:
        writer = PdfWriter()
        pages = 1 + n % 2
        for _ in range(pages):
            writer.add_blank_page(612, 792)
        writer.write(buf)
        return f"song{n}.pdf", buf.getvalue(), "application/pdf", pages
    if kind == 1:
        Image.new("RGBA", (800, 1100), (250, 250, 250, 180)).save(buf, "PNG")
        return f"song{n}.png", buf.getvalue(), "image/png", 1
    Image.new("RGB", (1400, 900), (235, 235, 235)).save(buf, "JPEG")
    return f"song{n}.jpg", buf.getvalue(), "image/jpeg", 1


def chord_file_on_disk(folder: Path, n: int) -> tuple[Path, int]:
    """The same files, written to disk for the browser's file picker. Returns (path, pages)."""
    name, data, _, pages = chord_file(n)
    path = folder / name
    path.write_bytes(data)
    return path, pages
