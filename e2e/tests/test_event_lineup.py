"""Building an event's lineup: library songs, songs created inline, drag to reorder."""

from playwright.sync_api import expect

from pages.event_page import EventPage
from pages.home_page import HomePage
from pages.song_page import SongPage
from support.data import LABELS, chord_file_on_disk, lyrics_for, next_sunday, video_for

NEW_SONGS = (6, 9)  # lineup positions (0-based) typed in as brand-new songs
RENAMED_LABEL = "Memorial Acclamation (sung)"  # changed on the song page for the first new song


def test_build_lineup_from_library_and_new_songs(admin_page, api, db, artifacts, uid):
    library = [api.create_song(f"Library {n:02d} {uid}", n) for n in range(1, 9)]
    titles = iter(s.title for s in library)
    new_titles = {i: f"Brand new {i} {uid}" for i in NEW_SONGS}
    name = f"Sunday Mass {uid}"

    event_id = HomePage(admin_page).open().create_event(
        name, next_sunday().isoformat(), "09:00", "https://www.youtube.com/playlist?list=PLsundaymass"
    )
    event = EventPage(admin_page)
    expect(admin_page.get_by_role("heading", name=name)).to_be_visible()
    expect(admin_page.get_by_text("No songs yet.")).to_be_visible()

    planned = []  # titles in the order they are added
    for i in range(10):
        if i in NEW_SONGS:
            shot = (lambda: admin_page.screenshot(path=str(artifacts / "desktop-add-song.png"))) if i == 6 else None
            event.add_new_song(new_titles[i], LABELS[i], before_click=shot)
            planned.append(new_titles[i])
        else:
            title = next(titles)
            event.add_from_library(title, LABELS[i], video="https://youtu.be/gloria-live" if i == 1 else None)
            planned.append(title)
    expect(event.rows).to_have_count(10)

    # Drag Holy (row 6) above Offertory (row 5); the new order survives a reload.
    event.drag_row(5, 4)
    expect(event.rows.nth(4)).to_contain_text(planned[5])
    admin_page.reload()
    expect(event.rows.nth(4)).to_contain_text(planned[5])
    order = [planned[i] for i in (0, 1, 2, 3, 5, 4, 6, 7, 8, 9)]
    labels = [LABELS[i] for i in (0, 1, 2, 3, 5, 4, 6, 7, 8, 9)]

    # Fill in the new songs from the lineup; Save goes back to the event.
    event_url = event.url
    new_ids = {}
    for i in NEW_SONGS:
        event.open_song(new_titles[i])
        song = SongPage(admin_page)
        expect(song.lyrics).to_have_value("")  # created with the title only
        path, _ = chord_file_on_disk(artifacts, i)
        song.upload_chords(path)
        expect(song.lineup_label(name)).to_have_value(LABELS[i])
        if i == 6:
            song.lineup_label(name).fill(RENAMED_LABEL)
            labels[order.index(new_titles[i])] = RENAMED_LABEL
        new_ids[i] = song.song_id
        song.fill(author="Composer", video=video_for(i), lyrics=lyrics_for(i))
        song.save_and_return_to(event_url)
        expect(event.rows).to_have_count(10)
    expect(event.lineup).to_contain_text(RENAMED_LABEL)
    admin_page.screenshot(path=str(artifacts / "desktop-event.png"), full_page=True)

    ids = {s.title: s.id for s in library} | {new_titles[i]: new_ids[i] for i in NEW_SONGS}
    saved = db.lineup(event_id)
    assert [row[0] for row in saved] == [ids[t] for t in order]
    assert [row[1] for row in saved] == labels
    assert saved[1][2] == "https://youtu.be/gloria-live"
    for i in NEW_SONGS:
        assert db.songs_titled(new_titles[i]) == 1  # created once, not duplicated
        assert db.song(new_ids[i])["lyrics"] == lyrics_for(i)
        assert db.chord_file_exists(new_ids[i])


def test_sidebar_expands_and_collapses(admin_page, sunday_mass):
    event = EventPage(admin_page).open(sunday_mass.id)
    event.expand_sidebar()
    assert event.sidebar_width() >= 180
    event.collapse_sidebar()
    assert event.sidebar_width() < 100
