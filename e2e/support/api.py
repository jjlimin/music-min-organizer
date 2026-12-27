"""Sets up test data through the admin API, so each UI test starts from the state it needs
without clicking through the screens other tests already cover."""

from dataclasses import dataclass, field

from playwright.sync_api import APIRequestContext

from support.data import LABELS, chord_file, lyrics_for, next_sunday, video_for


@dataclass
class Song:
    id: int
    title: str
    lyrics: str
    video: str
    pages: int  # chord sheet pages (0 = no chord sheet)


@dataclass
class Event:
    id: int
    name: str
    date: str
    songs: list[Song] = field(default_factory=list)  # in lineup order
    gloria_video: str = "https://youtu.be/gloria-live"  # lineup item 2 overrides its song's video


class AdminApi:
    def __init__(self, request: APIRequestContext):
        self.request = request

    def _ok(self, response, status: int = 200):
        assert response.status == status, f"{response.url} -> {response.status}: {response.text()}"
        return response.json()

    def create_song(self, title: str, n: int, with_chords: bool = True) -> Song:
        song = self._ok(
            self.request.post(
                "/api/admin/songs",
                data={"title": title, "lyrics": lyrics_for(n), "youtube_url": video_for(n), "author": f"Composer {n}"},
            ),
            201,
        )
        pages = 0
        if with_chords:
            name, data, mime, pages = chord_file(n)
            self._ok(
                self.request.put(
                    f"/api/admin/songs/{song['id']}/chord-file",
                    multipart={"file": {"name": name, "mimeType": mime, "buffer": data}},
                )
            )
        return Song(song["id"], title, lyrics_for(n), video_for(n), pages)

    def create_event(self, name: str, date: str | None = None) -> Event:
        date = date or next_sunday().isoformat()
        body = {"name": name, "event_type": "Mass", "date": date, "time": "09:00"}
        event = self._ok(self.request.post("/api/admin/events", data=body), 201)
        return Event(event["id"], name, date)

    def set_lineup(self, event: Event, songs: list[Song]) -> None:
        items = [{"song_id": s.id, "label": LABELS[i]} for i, s in enumerate(songs)]
        if len(items) > 1:
            items[1]["youtube_url_override"] = event.gloria_video
        self._ok(self.request.put(f"/api/admin/events/{event.id}/lineup", data=items))
        event.songs = list(songs)

    def lineup(self, event_id: int) -> list[dict]:
        return self._ok(self.request.get(f"/api/admin/events/{event_id}"))["lineup"]

    def team_token(self) -> str:
        return self._ok(self.request.get("/api/admin/team-link"))["token"]
