"""Small real files (PDF, PNG, JPG) for upload tests."""

from io import BytesIO

from PIL import Image
from pypdf import PdfWriter


def pdf_bytes(pages: int = 1) -> bytes:
    writer = PdfWriter()
    for _ in range(pages):
        writer.add_blank_page(width=612, height=792)
    buf = BytesIO()
    writer.write(buf)
    return buf.getvalue()


def png_bytes(alpha: bool = True) -> bytes:
    img = Image.new("RGBA" if alpha else "RGB", (200, 300), (10, 20, 30, 128) if alpha else (10, 20, 30))
    buf = BytesIO()
    img.save(buf, "PNG")
    return buf.getvalue()


def jpg_bytes() -> bytes:
    buf = BytesIO()
    Image.new("RGB", (300, 200), (200, 100, 50)).save(buf, "JPEG")
    return buf.getvalue()
