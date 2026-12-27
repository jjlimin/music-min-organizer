"""Creating songs on the song page, with each kind of chord sheet."""

import pytest

from pages.song_page import SongPage
from support.data import chord_file_on_disk, lyrics_for, video_for


@pytest.mark.parametrize("n, kind", [(3, "pdf"), (1, "png"), (2, "jpg")])
def test_create_song_with_lyrics_video_and_chord_sheet(admin_page, db, artifacts, uid, n, kind):
    title = f"New {kind.upper()} song {uid}"
    song = SongPage(admin_page).open_new()
    song.title.fill(title)
    song.fill(author=f"Composer {n}", video=video_for(n), lyrics=lyrics_for(n))
    song_id = song.save_new()
    path, _ = chord_file_on_disk(artifacts, n)
    assert path.suffix == f".{kind}"
    song.upload_chords(path)

    saved = db.song(song_id)
    assert saved["title"] == title
    assert saved["author"] == f"Composer {n}"
    assert saved["lyrics"] == lyrics_for(n)
    assert saved["youtube_url"] == video_for(n)
    assert db.chord_file_exists(song_id)
