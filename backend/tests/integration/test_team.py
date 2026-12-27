"""Team share link: read-only access to events, songs and chord sheets without login."""

from tests.factories import make_event, make_song, put_lineup, team_token, upload_chords
from tests.sample_files import png_bytes


def test_team_link_requires_admin(client):
    assert client.get("/api/admin/team-link").status_code == 401
    assert client.post("/api/admin/team-link/regenerate").status_code == 401


def test_token_is_stable_and_long(admin):
    t1, t2 = team_token(admin), team_token(admin)
    assert t1 == t2 and len(t1) >= 40


def test_valid_and_invalid_token(admin, client):
    token = team_token(admin)
    assert client.get(f"/api/team/{token}/events").status_code == 200
    r = client.get("/api/team/wrong-token/events")
    assert r.status_code == 404
    assert r.json()["detail"] == "This team link is not valid"


def test_no_token_created_yet_rejects_everything(client):
    assert client.get("/api/team/anything/events").status_code == 404


def test_regenerate_kills_old_link(admin, client):
    old = team_token(admin)
    new = admin.post("/api/admin/team-link/regenerate").json()["token"]
    assert new != old
    assert client.get(f"/api/team/{old}/events").status_code == 404
    assert client.get(f"/api/team/{new}/events").status_code == 200


def test_team_sees_drafts_and_finals_with_lineup(admin, client):
    token = team_token(admin)
    song = make_song(admin, youtube_url="https://youtu.be/default")
    draft = make_event(admin, name="Draft one", date="2026-12-01")
    final = make_event(admin, name="Final one", date="2026-11-30", status="final")
    put_lineup(admin, draft["id"], [
        {"song_id": song["id"], "label": "Entrance", "youtube_url_override": "https://youtu.be/override"},
        {"song_id": song["id"], "label": "Recessional"},
    ])

    events = client.get(f"/api/team/{token}/events").json()
    assert [(e["name"], e["status"]) for e in events] == [("Final one", "final"), ("Draft one", "draft")]

    detail = client.get(f"/api/team/{token}/events/{draft['id']}").json()
    assert detail["lineup"][0]["video_url"] == "https://youtu.be/override"
    assert detail["lineup"][1]["video_url"] == "https://youtu.be/default"
    assert "I, the Lord" in detail["lineup"][0]["song"]["lyrics"]
    assert final["id"]


def test_team_chord_file(admin, client):
    token = team_token(admin)
    song = make_song(admin)
    data = png_bytes()
    upload_chords(admin, song["id"], data, "c.png", "image/png")
    r = client.get(f"/api/team/{token}/songs/{song['id']}/chord-file")
    assert r.status_code == 200 and r.content == data
    assert client.get(f"/api/team/bad/songs/{song['id']}/chord-file").status_code == 404


def test_team_api_is_read_only(admin, client):
    token = team_token(admin)
    event = make_event(admin)
    song = make_song(admin)
    base = f"/api/team/{token}"
    assert client.post(f"{base}/events", json={}).status_code == 405
    assert client.put(f"{base}/events/{event['id']}", json={}).status_code == 405
    assert client.delete(f"{base}/events/{event['id']}").status_code == 405
    assert client.put(f"{base}/songs/{song['id']}/chord-file").status_code == 405
    # The team link never unlocks admin endpoints.
    assert client.get("/api/admin/events").status_code == 401


def test_lan_addresses_override_and_docker(admin, monkeypatch):
    monkeypatch.setenv("LAN_ADDRESSES", "192.168.1.20, 10.0.0.5")
    assert admin.get("/api/admin/team-link").json()["lan_addresses"] == ["192.168.1.20", "10.0.0.5"]
    monkeypatch.delenv("LAN_ADDRESSES")
    monkeypatch.setenv("RUNNING_IN_DOCKER", "1")
    assert admin.get("/api/admin/team-link").json()["lan_addresses"] == []


def test_health(client, monkeypatch):
    monkeypatch.delenv("APP_VERSION", raising=False)
    assert client.get("/api/health").json() == {"ok": True, "version": "dev"}
    monkeypatch.setenv("APP_VERSION", "abc123")
    assert client.get("/api/health").json() == {"ok": True, "version": "abc123"}


def test_team_song_library(admin, client):
    token = team_token(admin)
    song = make_song(admin, title="Amazing Grace")
    r = client.get(f"/api/team/{token}/songs")
    assert r.status_code == 200
    assert [s["title"] for s in r.json()] == ["Amazing Grace"]
    r = client.get(f"/api/team/{token}/songs/{song['id']}")
    assert r.status_code == 200 and r.json()["lyrics"] == song["lyrics"]
    assert client.get(f"/api/team/{token}/songs/999").status_code == 404
    assert client.get("/api/team/wrong-token/songs").status_code == 404


def test_team_chord_packet(admin, client):
    token = team_token(admin)
    with_chords = make_song(admin, title="Has chords")
    without = make_song(admin, title="No chords")
    upload_chords(admin, with_chords["id"], png_bytes(), "c.png", "image/png")
    event = make_event(admin, name="Sunday Mass", date="2026-11-29")
    put_lineup(admin, event["id"], [
        {"song_id": with_chords["id"], "label": "Entrance"},
        {"song_id": without["id"], "label": "Communion"},
    ])
    base = f"/api/team/{token}/events/{event['id']}"

    check = client.get(f"{base}/chords/check").json()
    assert [x["title"] for x in check["included"]] == ["Has chords"]
    assert check["missing"] == [{"position": 2, "label": "Communion", "title": "No chords"}]

    r = client.get(f"{base}/chords.pdf")
    assert r.status_code == 200
    assert r.headers["content-type"] == "application/pdf"
    assert 'filename="2026-11-29_Sunday-Mass_chords.pdf"' in r.headers["content-disposition"]
    assert r.content.startswith(b"%PDF")


def test_team_chord_packet_errors(admin, client):
    token = team_token(admin)
    song = make_song(admin)
    event = make_event(admin)
    put_lineup(admin, event["id"], [{"song_id": song["id"]}])

    r = client.get(f"/api/team/{token}/events/{event['id']}/chords.pdf")
    assert r.status_code == 400 and "chord sheet" in r.json()["detail"]
    assert client.get(f"/api/team/{token}/events/99999/chords.pdf").status_code == 404
    assert client.get(f"/api/team/{token}/events/99999/chords/check").status_code == 404
    assert client.get(f"/api/team/bad/events/{event['id']}/chords.pdf").status_code == 404
    assert client.get(f"/api/team/bad/events/{event['id']}/chords/check").status_code == 404
