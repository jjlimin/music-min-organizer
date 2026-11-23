from io import BytesIO

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.util import Inches

from app.exports.slides import font_size_for

from .test_events import make_event, put_lineup
from .test_songs import make_song


def slide_lines(prs):
    out = []
    for slide in prs.slides:
        lines = []
        for shape in slide.shapes:
            if shape.has_text_frame:
                lines.extend(p.text for p in shape.text_frame.paragraphs)
        out.append(lines)
    return out


def test_slides_export(admin):
    a = make_song(admin, title="Here I Am, Lord", lyrics="I, the Lord of sea and sky\nI have heard\n\nHere I am, Lord\n\nI will go")
    b = make_song(admin, title="No Lyrics Song", lyrics="")
    c = make_song(admin, title="Take and Receive", lyrics="Take, Lord, receive\r\n\r\nAll I have")
    event = make_event(admin, name="Sunday Mass / Advent", date="2026-11-29")
    put_lineup(admin, event["id"], [
        {"song_id": a["id"], "label": "Entrance"},
        {"song_id": b["id"]},
        {"song_id": c["id"], "label": "Offertory"},
    ])

    r = admin.get(f"/api/admin/events/{event['id']}/export/slides.pptx")
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("application/vnd.openxmlformats-officedocument.presentationml")
    assert 'filename="2026-11-29_Sunday-Mass-Advent_slides.pptx"' in r.headers["content-disposition"]

    prs = Presentation(BytesIO(r.content))
    # Black bold text on white.
    for slide in prs.slides:
        assert slide.background.fill.fore_color.rgb == RGBColor(0xFF, 0xFF, 0xFF)
    lyric_run = prs.slides[1].shapes[0].text_frame.paragraphs[0].runs[0]
    assert lyric_run.font.bold and lyric_run.font.color.rgb == RGBColor(0, 0, 0)
    assert prs.slide_width == Inches(13.333) and prs.slide_height == Inches(7.5)
    # (1 title + 3 chunks) + (1 title + 0) + (1 title + 2 chunks) = 8
    assert slide_lines(prs) == [
        ["ENTRANCE", "Here I Am, Lord"],
        ["I, the Lord of sea and sky", "I have heard"],
        ["Here I am, Lord"],
        ["I will go"],
        ["No Lyrics Song"],
        ["OFFERTORY", "Take and Receive"],
        ["Take, Lord, receive"],
        ["All I have"],
    ]


def test_empty_lineup_rejected(admin):
    event = make_event(admin)
    r = admin.get(f"/api/admin/events/{event['id']}/export/slides.pptx")
    assert r.status_code == 400
    assert "lineup" in r.json()["detail"]


def test_export_requires_admin(client):
    assert client.get("/api/admin/events/1/export/slides.pptx").status_code == 401


def test_font_size_bounds():
    assert font_size_for("Short") == 66
    assert font_size_for("\n".join(["line"] * 12)) == 34
    assert font_size_for("x" * 200) == 34  # never below the readable minimum
