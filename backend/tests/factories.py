"""Builders for test data, made through the admin API the way the app makes them."""

PASSWORD = "test-password"


def make_song(admin, **fields):
    body = {"title": "Here I Am, Lord", "lyrics": "I, the Lord of sea and sky\n\nHere I am, Lord"}
    body.update(fields)
    r = admin.post("/api/admin/songs", json=body)
    assert r.status_code == 201, r.text
    return r.json()


def upload_chords(admin, song_id, data, filename="chords.pdf", mime="application/pdf"):
    return admin.put(
        f"/api/admin/songs/{song_id}/chord-file", files={"file": (filename, data, mime)}
    )


def make_event(admin, **fields):
    body = {"name": "Sunday Mass", "event_type": "Mass", "date": "2026-11-23"}
    body.update(fields)
    r = admin.post("/api/admin/events", json=body)
    assert r.status_code == 201, r.text
    return r.json()


def put_lineup(admin, event_id, items):
    return admin.put(f"/api/admin/events/{event_id}/lineup", json=items)


def team_token(admin):
    r = admin.get("/api/admin/team-link")
    assert r.status_code == 200
    return r.json()["token"]
