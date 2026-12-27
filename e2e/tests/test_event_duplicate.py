"""Reusing an event for next week, and deleting a song that a lineup uses."""

import datetime as dt

from playwright.sync_api import expect

from pages.event_page import EventPage
from pages.home_page import HomePage
from pages.song_page import SongPage


def test_duplicate_event_and_swap_a_song(admin_page, api, db, sunday_mass, uid):
    extra = api.create_song(f"Song 11 {uid}", 11)
    week_later = (dt.date.fromisoformat(sunday_mass.date) + dt.timedelta(days=7)).isoformat()

    copy_id = HomePage(admin_page).open().duplicate_event(sunday_mass.name, sunday_mass.date, week_later)
    assert copy_id != sunday_mass.id
    event = EventPage(admin_page)
    expect(event.lineup.locator("li")).to_have_count(10)
    event.swap_song(10, extra.title)
    expect(event.lineup.locator("li").nth(9)).to_contain_text(extra.title)

    original_ids = [s.id for s in sunday_mass.songs]
    copy = db.lineup(copy_id)
    assert [row[0] for row in copy] == original_ids[:9] + [extra.id]
    assert copy[9][1] == "Recessional"  # the label stays when the song is swapped
    assert [row[0] for row in db.lineup(sunday_mass.id)] == original_ids  # original untouched


def test_deleting_a_song_removes_it_from_the_lineup(admin_page, db, sunday_mass, uid):
    title = f"Throwaway {uid}"
    event = EventPage(admin_page).open(sunday_mass.id)
    event.add_new_song(title)
    expect(event.lineup.locator("li")).to_have_count(11)
    event_url = event.url

    event.open_song(title)
    SongPage(admin_page).delete(expect_warning="from the lineup of 1 event")
    admin_page.wait_for_url(event_url)
    expect(event.lineup.locator("li")).to_have_count(10)
    assert db.songs_titled(title) == 0
