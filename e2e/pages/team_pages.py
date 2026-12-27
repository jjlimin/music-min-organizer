"""The team's read-only pages, opened from the share link (/t/<token>) with no login."""

from pathlib import Path

from playwright.sync_api import Page


class TeamPages:
    def __init__(self, page: Page):
        self.page = page
        self.upcoming = page.get_by_test_id("team-upcoming")
        self.lineup = page.get_by_test_id("team-lineup")
        self.songs = page.get_by_test_id("team-songs")
        self.title = page.locator("h1")
        self.lyrics = page.get_by_test_id("team-lyrics")
        self.video_link = page.get_by_test_id("video-link")
        self.link = page.get_by_test_id("team-link")

    def open(self, link: str) -> "TeamPages":
        self.page.goto(link)
        return self

    def event_row(self, event_id: int):
        return self.upcoming.locator("li", has=self.page.locator(f"a[href$='/events/{event_id}']"))

    def open_event(self, event_id: int) -> None:
        self.upcoming.locator(f"a[href$='/events/{event_id}']").click()

    def download_chord_packet(self, folder: Path) -> Path:
        with self.page.expect_download() as d:
            self.page.get_by_test_id("chord-packet").click()
        path = folder / ("team_" + d.value.suggested_filename)
        d.value.save_as(path)
        return path

    def open_first_song(self) -> None:
        self.lineup.locator("li a").first.click()

    def next_song(self) -> None:
        self.page.locator(".prev-next a", has_text="→").click()

    def show_chords(self) -> None:
        self.page.get_by_role("tab", name="Chords").click()

    def go_to(self, sidebar_link: str) -> None:
        self.page.get_by_role("link", name=sidebar_link).click()
