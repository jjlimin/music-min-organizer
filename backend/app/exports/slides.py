"""PowerPoint export: one title slide per lineup song, then one slide per lyric chunk."""

from dataclasses import dataclass
from io import BytesIO

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.util import Inches, Pt

from ..lyrics import chunk_lyrics

SLIDE_WIDTH = Inches(13.333)  # 16:9
SLIDE_HEIGHT = Inches(7.5)
MARGIN = Inches(0.5)
# Black bold text on a white background.
WHITE = RGBColor(0xFF, 0xFF, 0xFF)
GREY = RGBColor(0x55, 0x55, 0x55)
BLACK = RGBColor(0, 0, 0)

MIN_FONT_PT = 34
MAX_FONT_PT = 66


@dataclass
class SlideSong:
    label: str | None
    title: str
    lyrics: str


def font_size_for(chunk: str) -> int:
    """Largest size (34-66pt) that should fit the chunk's line count and longest line.

    Usable area is about 12.3in x 6.5in (886pt x 468pt). Average bold character width is
    a little over half the font size; line height is about 1.25x the font size.
    Long lines still wrap, so the minimum keeps text readable from the back.
    """
    lines = chunk.split("\n")
    by_height = 468 / (len(lines) * 1.25)
    by_width = 886 / (max(len(line) for line in lines) * 0.56)
    return int(max(MIN_FONT_PT, min(MAX_FONT_PT, by_height, by_width)))


def _blank_slide(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])  # layout 6 = blank
    fill = slide.background.fill
    fill.solid()
    fill.fore_color.rgb = WHITE
    box = slide.shapes.add_textbox(MARGIN, MARGIN, SLIDE_WIDTH - 2 * MARGIN, SLIDE_HEIGHT - 2 * MARGIN)
    frame = box.text_frame
    frame.word_wrap = True
    frame.vertical_anchor = MSO_ANCHOR.MIDDLE
    return frame


def _add_line(frame, text: str, size: int, color: RGBColor, bold: bool = False, first: bool = False):
    paragraph = frame.paragraphs[0] if first else frame.add_paragraph()
    paragraph.alignment = PP_ALIGN.CENTER
    run = paragraph.add_run()
    run.text = text
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.color.rgb = color
    run.font.name = "Calibri"


def build_pptx(songs: list[SlideSong]) -> bytes:
    prs = Presentation()
    prs.slide_width = SLIDE_WIDTH
    prs.slide_height = SLIDE_HEIGHT

    for song in songs:
        frame = _blank_slide(prs)
        first = True
        if song.label:
            _add_line(frame, song.label.upper(), 32, GREY, bold=True, first=True)
            first = False
        _add_line(frame, song.title, MAX_FONT_PT, BLACK, bold=True, first=first)

        for chunk in chunk_lyrics(song.lyrics):
            frame = _blank_slide(prs)
            size = font_size_for(chunk)
            for i, line in enumerate(chunk.split("\n")):
                _add_line(frame, line, size, BLACK, bold=True, first=(i == 0))

    out = BytesIO()
    prs.save(out)
    return out.getvalue()
