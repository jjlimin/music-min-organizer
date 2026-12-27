"""Read-only look at the app's SQLite database, to check what the UI really saved."""

import sqlite3
from pathlib import Path


class Database:
    def __init__(self, data_dir: Path):
        self.data_dir = data_dir

    def rows(self, sql: str, *params) -> list[tuple]:
        con = sqlite3.connect(f"file:{self.data_dir / 'app.db'}?mode=ro", uri=True)
        try:
            return con.execute(sql, params).fetchall()
        finally:
            con.close()

    def song(self, song_id: int) -> dict:
        row = self.rows("select title, author, lyrics, youtube_url, chord_file_path from song where id=?", song_id)[0]
        return dict(zip(("title", "author", "lyrics", "youtube_url", "chord_file_path"), row, strict=True))

    def songs_titled(self, title: str) -> int:
        return self.rows("select count(*) from song where title=?", title)[0][0]

    def lineup(self, event_id: int) -> list[tuple]:
        """(song_id, label, youtube_url_override) for each item, in order."""
        return self.rows(
            "select song_id, label, youtube_url_override from lineup_item where event_id=? order by position",
            event_id,
        )

    def chord_file_exists(self, song_id: int) -> bool:
        path = self.song(song_id)["chord_file_path"]
        return bool(path) and (self.data_dir / "uploads" / Path(path).name).is_file()
