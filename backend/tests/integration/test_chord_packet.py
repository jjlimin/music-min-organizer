"""Chord packet export: all chord sheets merged into one PDF in lineup order."""

from io import BytesIO

from PIL import Image
from pypdf import PdfReader

from tests.factories import make_event, make_song, put_lineup, upload_chords
from tests.sample_files import jpg_bytes, pdf_bytes, png_bytes


def page_sizes(content):
    return [(round(float(p.mediabox.width)), round(float(p.mediabox.height))) for p in PdfReader(BytesIO(content)).pages]


def wide_png():
    buf = BytesIO()
    Image.new("RGBA", (1200, 500), (0, 0, 0, 0)).save(buf, "PNG")
    return buf.getvalue()


def test_chord_packet_merges_in_lineup_order(admin):
    a = make_song(admin, title="Two-page PDF")
    b = make_song(admin, title="Transparent PNG")
    c = make_song(admin, title="No chords")
    d = make_song(admin, title="JPG")
    upload_chords(admin, a["id"], pdf_bytes(2), "a.pdf", "application/pdf")  # 612x792 pages
    upload_chords(admin, b["id"], png_bytes(alpha=True), "b.png", "image/png")  # tall -> portrait Letter
    upload_chords(admin, d["id"], jpg_bytes(), "d.jpg", "image/jpeg")  # wide -> landscape Letter
    event = make_event(admin, name="Sunday Mass", date="2026-11-29")
    put_lineup(admin, event["id"], [
        {"song_id": d["id"], "label": "Entrance"},
        {"song_id": a["id"], "label": "Offertory"},
        {"song_id": c["id"], "label": "Communion"},
        {"song_id": b["id"], "label": "Recessional"},
        {"song_id": d["id"], "label": "Reprise"},  # same song again: included once
    ])

    check = admin.get(f"/api/admin/events/{event['id']}/export/chords/check").json()
    assert [x["title"] for x in check["included"]] == ["JPG", "Two-page PDF", "Transparent PNG"]
    assert check["missing"] == [{"position": 3, "label": "Communion", "title": "No chords"}]

    r = admin.get(f"/api/admin/events/{event['id']}/export/chords.pdf")
    assert r.status_code == 200
    assert r.headers["content-type"] == "application/pdf"
    assert 'filename="2026-11-29_Sunday-Mass_chords.pdf"' in r.headers["content-disposition"]
    # JPG (landscape), 2 PDF pages, PNG (portrait) = 4 pages in lineup order
    assert page_sizes(r.content) == [(792, 612), (612, 792), (612, 792), (612, 792)]


def test_no_chord_sheets_at_all(admin):
    a = make_song(admin)
    event = make_event(admin)
    put_lineup(admin, event["id"], [{"song_id": a["id"]}])
    r = admin.get(f"/api/admin/events/{event['id']}/export/chords.pdf")
    assert r.status_code == 400
    assert "chord sheet" in r.json()["detail"]


def test_wide_transparent_screenshot_becomes_landscape_page(admin):
    a = make_song(admin)
    upload_chords(admin, a["id"], wide_png(), "wide.png", "image/png")
    event = make_event(admin)
    put_lineup(admin, event["id"], [{"song_id": a["id"]}])
    r = admin.get(f"/api/admin/events/{event['id']}/export/chords.pdf")
    assert page_sizes(r.content) == [(792, 612)]


def test_chords_export_requires_admin(client):
    assert client.get("/api/admin/events/1/export/chords.pdf").status_code == 401
    assert client.get("/api/admin/events/1/export/chords/check").status_code == 401
