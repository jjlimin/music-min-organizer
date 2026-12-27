"""What the team sees on a phone through the share link, with no login."""

from playwright.sync_api import expect
from pypdf import PdfReader

from pages.common import has_horizontal_scroll
from pages.team_pages import TeamPages


def test_team_walks_the_lineup_on_a_phone(phone_page, api, sunday_mass, base_url, artifacts):
    link = f"{base_url}/t/{api.team_token()}"
    team = TeamPages(phone_page).open(link)
    expect(team.event_row(sunday_mass.id).locator(".badge.draft")).to_have_count(1)

    team.open_event(sunday_mass.id)
    expect(team.lineup.locator("li")).to_have_count(10)
    assert not has_horizontal_scroll(phone_page), "horizontal scroll on the team event page"
    chords = PdfReader(team.download_chord_packet(artifacts))
    assert len(chords.pages) == sum(s.pages for s in sunday_mass.songs)

    team.open_first_song()
    for i, song in enumerate(sunday_mass.songs):
        expect(team.title).to_have_text(song.title)
        expect(team.lyrics).to_contain_text("Verse 1, line 1")
        expected_video = sunday_mass.gloria_video if i == 1 else song.video
        expect(team.video_link).to_have_attribute("href", expected_video)
        if i < len(sunday_mass.songs) - 1:
            team.next_song()
    team.show_chords()
    expect(phone_page.locator(".chord-image img, .chord-pdf a").first).to_be_visible()
    assert not has_horizontal_scroll(phone_page), "horizontal scroll on the team song page"


def test_team_library_and_settings_are_read_only(phone_page, api, sunday_mass, base_url):
    link = f"{base_url}/t/{api.team_token()}"
    team = TeamPages(phone_page).open(link)

    team.go_to("Songs")
    for song in sunday_mass.songs:
        expect(team.songs.get_by_text(song.title, exact=True)).to_be_visible()
    expect(phone_page.get_by_text("New song")).to_have_count(0)
    team.songs.get_by_text(sunday_mass.songs[2].title, exact=True).click()
    expect(team.title).to_have_text(sunday_mass.songs[2].title)
    expect(team.lyrics).to_contain_text("Verse 1, line 1")

    team.go_to("Settings")
    expect(team.link).to_have_text(link)
    expect(phone_page.get_by_text("Make a new link")).to_have_count(0)
    assert "Download" not in phone_page.content()
    assert phone_page.request.get("/api/admin/events").status == 401  # the link gives no admin access
