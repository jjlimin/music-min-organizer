"""The song editor: /admin/songs/new or /admin/songs/<id>."""

from pathlib import Path

from playwright.sync_api import Locator, Page, expect

from pages.common import id_from_url, wait_for_id_in_url


class SongPage:
    def __init__(self, page: Page):
        self.page = page
        self.title = page.get_by_label("Title")
        self.author = page.get_by_label("Author / artist")
        self.video = page.get_by_label("YouTube link (default version)")
        self.lyrics = page.get_by_label("Lyrics")

    def open_new(self) -> "SongPage":
        self.page.goto("/admin/songs/new")
        return self

    @property
    def song_id(self) -> int:
        return id_from_url(self.page)

    def fill(self, author: str, video: str, lyrics: str) -> None:
        self.author.fill(author)
        self.video.fill(video)
        self.lyrics.fill(lyrics)

    def save_new(self) -> int:
        """Saves a new song; the app moves to its page. Returns its id."""
        self.page.click("button:has-text('Save')")
        song_id = wait_for_id_in_url(self.page)
        expect(self.page.get_by_text("Unsaved changes")).to_have_count(0)
        return song_id

    def save_and_return_to(self, url: str) -> None:
        """Saves a song opened from a lineup; the app goes back to the event."""
        self.page.click("button:has-text('Save')")
        self.page.wait_for_url(url)

    def upload_chords(self, path: Path) -> None:
        self.page.get_by_test_id("chord-input").set_input_files(str(path))
        expect(self.page.locator("text=Chord sheet uploaded")).to_be_visible()

    def lineup_label(self, event_name: str) -> Locator:
        """The label field shown when the song was opened from an event's lineup."""
        return self.page.get_by_label(f"Label in {event_name}")

    def delete(self, expect_warning: str) -> None:
        self.page.get_by_role("button", name="Delete song").click()
        dialog = self.page.locator("dialog[open]")
        expect(dialog).to_contain_text(expect_warning)
        dialog.get_by_role("button", name="Delete song").click()
