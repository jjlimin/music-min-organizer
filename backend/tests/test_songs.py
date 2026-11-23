import datetime as dt

from sqlmodel import Session

from app.files import MAX_UPLOAD_BYTES
from app.models import Event, LineupItem

from .samples import jpg_bytes, pdf_bytes, png_bytes


def make_song(admin, **fields):
    body = {"title": "Here I Am, Lord", "lyrics": "I, the Lord of sea and sky\n\nHere I am, Lord"}
    body.update(fields)
    r = admin.post("/api/admin/songs", json=body)
    assert r.status_code == 201, r.text
    return r.json()


def upload(admin, song_id, data, filename="chords.pdf", mime="application/pdf"):
    return admin.put(
        f"/api/admin/songs/{song_id}/chord-file", files={"file": (filename, data, mime)}
    )


def test_songs_require_login(client):
    assert client.get("/api/admin/songs").status_code == 401
    assert client.post("/api/admin/songs", json={"title": "x"}).status_code == 401


def test_song_crud(admin):
    song = make_song(admin, author="Dan Schutte", youtube_url="https://www.youtube.com/watch?v=abc")
    assert song["author"] == "Dan Schutte"
    assert song["chord_file"] is None
    assert song["usage_count"] == 0

    r = admin.put(
        f"/api/admin/songs/{song['id']}",
        json={"title": "  Here I Am  ", "author": "  ", "lyrics": "new", "youtube_url": ""},
    )
    assert r.status_code == 200
    updated = r.json()
    assert updated["title"] == "Here I Am"
    assert updated["author"] is None
    assert updated["youtube_url"] is None

    assert admin.get(f"/api/admin/songs/{song['id']}").json()["lyrics"] == "new"
    assert admin.delete(f"/api/admin/songs/{song['id']}").status_code == 204
    assert admin.get(f"/api/admin/songs/{song['id']}").status_code == 404


def test_title_required_and_url_checked(admin):
    assert admin.post("/api/admin/songs", json={"title": "   "}).status_code == 422
    r = admin.post("/api/admin/songs", json={"title": "x", "youtube_url": "javascript:alert(1)"})
    assert r.status_code == 422


def test_search_is_case_insensitive_and_sorted(admin):
    make_song(admin, title="Here I Am, Lord")
    make_song(admin, title="amazing grace")
    make_song(admin, title="Be Not Afraid")
    titles = [s["title"] for s in admin.get("/api/admin/songs").json()]
    assert titles == ["amazing grace", "Be Not Afraid", "Here I Am, Lord"]
    found = admin.get("/api/admin/songs", params={"q": "here"}).json()
    assert [s["title"] for s in found] == ["Here I Am, Lord"]


def test_upload_pdf_png_jpg(admin, settings):
    song = make_song(admin)
    for data, name, mime in [
        (pdf_bytes(2), "sheet.pdf", "application/pdf"),
        (png_bytes(alpha=True), "screenshot.png", "image/png"),
        (jpg_bytes(), "photo.jpg", "image/jpeg"),
    ]:
        r = upload(admin, song["id"], data, name, mime)
        assert r.status_code == 200, r.text
        assert r.json()["chord_file"] == {"name": name, "mime": mime}
        files = list(settings.uploads_dir.iterdir())
        assert len(files) == 1, "replacing a file must remove the old one"
        got = admin.get(f"/api/admin/songs/{song['id']}/chord-file")
        assert got.status_code == 200
        assert got.headers["content-type"].startswith(mime)
        assert got.content == data


def test_upload_type_detected_by_content(admin, settings):
    song = make_song(admin)
    # Text file renamed to .pdf is still rejected.
    r = upload(admin, song["id"], b"just some text", "fake.pdf", "application/pdf")
    assert r.status_code == 415
    # A real PNG with a wrong name is accepted as PNG.
    r = upload(admin, song["id"], png_bytes(), "weird.txt", "text/plain")
    assert r.status_code == 200
    assert r.json()["chord_file"]["mime"] == "image/png"


def test_upload_too_big(admin):
    song = make_song(admin)
    big = b"%PDF-" + b"0" * MAX_UPLOAD_BYTES
    assert upload(admin, song["id"], big).status_code == 413


def test_upload_corrupt_pdf(admin, settings):
    song = make_song(admin)
    r = upload(admin, song["id"], b"%PDF-1.7\nthis is not really a pdf")
    assert r.status_code == 400
    assert list(settings.uploads_dir.iterdir()) == []


def test_remove_chord_file(admin, settings):
    song = make_song(admin)
    upload(admin, song["id"], pdf_bytes())
    r = admin.delete(f"/api/admin/songs/{song['id']}/chord-file")
    assert r.status_code == 200
    assert r.json()["chord_file"] is None
    assert list(settings.uploads_dir.iterdir()) == []
    assert admin.get(f"/api/admin/songs/{song['id']}/chord-file").status_code == 404


def test_delete_removes_song_from_lineups(admin, app, settings):
    first = make_song(admin, title="First")
    used = make_song(admin, title="Used")
    last = make_song(admin, title="Last")
    upload(admin, used["id"], pdf_bytes())
    with Session(app.state.engine) as s:
        event = Event(name="Sunday Mass", date=dt.date(2026, 11, 23))
        s.add(event)
        s.commit()
        for position, song in enumerate([first, used, last], start=1):
            s.add(LineupItem(event_id=event.id, song_id=song["id"], position=position))
        s.commit()
        event_id = event.id

    assert admin.get(f"/api/admin/songs/{used['id']}").json()["usage_count"] == 1

    assert admin.delete(f"/api/admin/songs/{used['id']}").status_code == 204
    assert admin.get(f"/api/admin/songs/{used['id']}").status_code == 404
    lineup = admin.get(f"/api/admin/events/{event_id}").json()["lineup"]
    assert [(i["position"], i["song"]["title"]) for i in lineup] == [(1, "First"), (2, "Last")]
    assert list(settings.uploads_dir.iterdir()) == []
