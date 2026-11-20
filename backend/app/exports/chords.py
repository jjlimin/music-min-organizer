"""Chord packet: every chord sheet of an event merged into one PDF, in lineup order."""

from io import BytesIO
from pathlib import Path

import img2pdf
from PIL import Image, ImageOps
from pypdf import PdfWriter

LETTER_PORTRAIT = (img2pdf.in_to_pt(8.5), img2pdf.in_to_pt(11))
LETTER_LANDSCAPE = (img2pdf.in_to_pt(11), img2pdf.in_to_pt(8.5))


def image_to_pdf(path: Path) -> bytes:
    """One Letter page with the image scaled to fit. Wide images get a landscape page.

    img2pdf refuses images with transparency (common in screenshots), so everything
    is flattened onto white RGB first.
    """
    with Image.open(path) as opened:
        img = ImageOps.exif_transpose(opened)
        if img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info):
            rgba = img.convert("RGBA")
            flat = Image.new("RGB", rgba.size, (255, 255, 255))
            flat.paste(rgba, mask=rgba.getchannel("A"))
            img = flat
        elif img.mode != "RGB":
            img = img.convert("RGB")
        page = LETTER_LANDSCAPE if img.width > img.height else LETTER_PORTRAIT
        buf = BytesIO()
        img.save(buf, "PNG")
    layout = img2pdf.get_layout_fun(page, fit=img2pdf.FitMode.into)
    return img2pdf.convert(buf.getvalue(), layout_fun=layout)


def build_chord_packet(files: list[tuple[Path, str]]) -> bytes:
    """Merge (path, mime) chord files in order into one PDF."""
    writer = PdfWriter()
    for path, mime in files:
        if mime == "application/pdf":
            writer.append(str(path))
        else:
            writer.append(BytesIO(image_to_pdf(path)))
    out = BytesIO()
    writer.write(out)
    return out.getvalue()
