from .test_songs import make_song


def make_event(admin, **fields):
    body = {"name": "Sunday Mass", "event_type": "Mass", "date": "2026-11-23"}
    body.update(fields)
    r = admin.post("/api/admin/events", json=body)
    assert r.status_code == 201, r.text
    return r.json()


def put_lineup(admin, event_id, items):
    return admin.put(f"/api/admin/events/{event_id}/lineup", json=items)


def test_events_require_login(client):
    assert client.get("/api/admin/events").status_code == 401
    assert client.get("/api/admin/suggestions").status_code == 401


def test_event_crud(admin):
    event = make_event(admin, time="09:00", playlist_url="https://www.youtube.com/playlist?list=PL1")
    assert event["status"] == "draft"
    assert event["lineup"] == []

    body = {**event, "name": "Christmas Mass", "status": "final", "notes": "  Call time 8:15 "}
    r = admin.put(f"/api/admin/events/{event['id']}", json=body)
    assert r.status_code == 200
    assert r.json()["name"] == "Christmas Mass"
    assert r.json()["status"] == "final"
    assert r.json()["notes"] == "Call time 8:15"

    assert admin.delete(f"/api/admin/events/{event['id']}").status_code == 204
    assert admin.get(f"/api/admin/events/{event['id']}").status_code == 404


def test_event_validation(admin):
    assert admin.post("/api/admin/events", json={"name": "x"}).status_code == 422  # no date
    assert admin.post("/api/admin/events", json={"name": " ", "date": "2026-01-01"}).status_code == 422
    r = admin.post("/api/admin/events", json={"name": "x", "date": "2026-01-01", "status": "maybe"})
    assert r.status_code == 422
    r = admin.post("/api/admin/events", json={"name": "x", "date": "2026-01-01", "playlist_url": "nope"})
    assert r.status_code == 422


def test_events_listed_by_date_with_counts(admin):
    later = make_event(admin, name="Later", date="2026-12-25")
    sooner = make_event(admin, name="Sooner", date="2026-11-30")
    song = make_song(admin)
    put_lineup(admin, later["id"], [{"song_id": song["id"]}, {"song_id": song["id"]}])
    events = admin.get("/api/admin/events").json()
    assert [(e["name"], e["item_count"]) for e in events] == [("Sooner", 0), ("Later", 2)]
    assert sooner["id"] != later["id"]


def test_lineup_save_reorder_and_override(admin):
    a = make_song(admin, title="A", youtube_url="https://youtu.be/default-a")
    b = make_song(admin, title="B")
    c = make_song(admin, title="C")
    event = make_event(admin)

    r = put_lineup(admin, event["id"], [
        {"song_id": a["id"], "label": "Entrance", "youtube_url_override": "https://youtu.be/other-a"},
        {"song_id": b["id"], "label": "Offertory", "note": "Skip verse 3"},
        {"song_id": c["id"], "label": "Recessional"},
    ])
    assert r.status_code == 200, r.text
    lineup = r.json()["lineup"]
    assert [(i["position"], i["song"]["title"], i["label"]) for i in lineup] == [
        (1, "A", "Entrance"), (2, "B", "Offertory"), (3, "C", "Recessional"),
    ]
    assert lineup[0]["video_url"] == "https://youtu.be/other-a"
    assert lineup[1]["note"] == "Skip verse 3"

    # Reorder: C first, A last; drop the override so the song default is used.
    r = put_lineup(admin, event["id"], [
        {"song_id": c["id"], "label": "Recessional"},
        {"song_id": b["id"], "label": "Offertory"},
        {"song_id": a["id"], "label": "Entrance"},
    ])
    lineup = admin.get(f"/api/admin/events/{event['id']}").json()["lineup"]
    assert [(i["position"], i["song"]["title"]) for i in lineup] == [(1, "C"), (2, "B"), (3, "A")]
    assert lineup[2]["video_url"] == "https://youtu.be/default-a"


def test_same_song_twice_allowed(admin):
    a = make_song(admin)
    event = make_event(admin)
    r = put_lineup(admin, event["id"], [{"song_id": a["id"]}, {"song_id": a["id"], "label": "Reprise"}])
    assert r.status_code == 200
    assert len(r.json()["lineup"]) == 2


def test_unknown_song_rejected_and_lineup_unchanged(admin):
    a = make_song(admin)
    event = make_event(admin)
    put_lineup(admin, event["id"], [{"song_id": a["id"]}])
    r = put_lineup(admin, event["id"], [{"song_id": a["id"]}, {"song_id": 9999}])
    assert r.status_code == 422
    assert len(admin.get(f"/api/admin/events/{event['id']}").json()["lineup"]) == 1


def test_delete_event_keeps_songs(admin):
    a = make_song(admin)
    event = make_event(admin)
    put_lineup(admin, event["id"], [{"song_id": a["id"]}])
    assert admin.delete(f"/api/admin/songs/{a['id']}").status_code == 409
    admin.delete(f"/api/admin/events/{event['id']}")
    assert admin.get(f"/api/admin/songs/{a['id']}").status_code == 200
    # Now unused, so it can be deleted.
    assert admin.delete(f"/api/admin/songs/{a['id']}").status_code == 204


def test_suggestions_include_builtins_and_used(admin):
    s = admin.get("/api/admin/suggestions").json()
    assert "Entrance" in s["labels"] and "Morning Worship" in s["labels"]
    assert "Mass" in s["event_types"]
    assert "Youth Night" not in s["event_types"]

    a = make_song(admin)
    event = make_event(admin, event_type="Youth Night")
    put_lineup(admin, event["id"], [{"song_id": a["id"], "label": "Altar Call"}, {"song_id": a["id"], "label": "entrance"}])
    s = admin.get("/api/admin/suggestions").json()
    assert "Altar Call" in s["labels"]
    assert "Youth Night" in s["event_types"]
    assert [x.lower() for x in s["labels"]].count("entrance") == 1
