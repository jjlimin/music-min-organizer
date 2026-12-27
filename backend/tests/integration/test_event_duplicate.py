"""Duplicating an event copies its details and lineup into an independent event."""

from tests.factories import make_event, make_song, put_lineup


def lineup_tuples(event):
    return [
        (i["position"], i["song"]["id"], i["label"], i["youtube_url_override"], i["note"])
        for i in event["lineup"]
    ]


def setup_event(admin):
    a, b, c = (make_song(admin, title=t) for t in ("A", "B", "C"))
    event = make_event(
        admin,
        name="Sunday Mass",
        date="2026-11-23",
        time="09:00",
        location="Main church",
        notes="Call time 8:15",
        playlist_url="https://www.youtube.com/playlist?list=PL1",
        status="final",
    )
    put_lineup(admin, event["id"], [
        {"song_id": a["id"], "label": "Entrance"},
        {"song_id": b["id"], "label": "Offertory", "youtube_url_override": "https://youtu.be/x", "note": "Skip v3"},
        {"song_id": c["id"], "label": "Recessional"},
    ])
    return admin.get(f"/api/admin/events/{event['id']}").json(), (a, b, c)


def test_duplicate_copies_everything(admin):
    original, _ = setup_event(admin)
    r = admin.post(f"/api/admin/events/{original['id']}/duplicate", json={"name": "Sunday Mass", "date": "2026-11-30"})
    assert r.status_code == 201, r.text
    copy = r.json()
    assert copy["id"] != original["id"]
    assert copy["date"] == "2026-11-30"
    assert copy["status"] == "draft"
    for key in ("name", "event_type", "time", "location", "notes", "playlist_url"):
        assert copy[key] == original[key], key
    assert lineup_tuples(copy) == lineup_tuples(original)
    assert {i["id"] for i in copy["lineup"]}.isdisjoint({i["id"] for i in original["lineup"]})


def test_copy_is_independent(admin):
    original, (a, b, c) = setup_event(admin)
    copy = admin.post(f"/api/admin/events/{original['id']}/duplicate", json={"name": "Next", "date": "2026-11-30"}).json()

    put_lineup(admin, copy["id"], [{"song_id": c["id"], "label": "Entrance"}])
    after = admin.get(f"/api/admin/events/{original['id']}").json()
    assert lineup_tuples(after) == lineup_tuples(original)

    admin.delete(f"/api/admin/events/{copy['id']}")
    assert admin.get(f"/api/admin/events/{original['id']}").status_code == 200


def test_duplicate_requires_name_and_date(admin):
    original, _ = setup_event(admin)
    url = f"/api/admin/events/{original['id']}/duplicate"
    assert admin.post(url, json={"name": "X"}).status_code == 422
    assert admin.post(url, json={"name": " ", "date": "2026-11-30"}).status_code == 422
    assert admin.post("/api/admin/events/999/duplicate", json={"name": "X", "date": "2026-11-30"}).status_code == 404


def test_duplicate_empty_event(admin):
    event = make_event(admin)
    copy = admin.post(f"/api/admin/events/{event['id']}/duplicate", json={"name": "Copy", "date": "2026-12-01"}).json()
    assert copy["lineup"] == []
