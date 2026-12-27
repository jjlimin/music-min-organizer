"""An event's page: details, lineup, side panel with exports."""

from pathlib import Path

from playwright.sync_api import Locator, Page, expect


class EventPage:
    def __init__(self, page: Page):
        self.page = page
        self.lineup = page.get_by_test_id("lineup")
        self.rows = page.get_by_test_id("lineup-row")
        self.dialog = page.locator("dialog[open]")
        self.sidebar = page.locator(".sidebar")

    def open(self, event_id: int) -> "EventPage":
        self.page.goto(f"/admin/events/{event_id}")
        return self

    @property
    def url(self) -> str:
        return self.page.url.split("?")[0]

    # ---- Adding songs ----

    def search_song(self, text: str) -> Locator:
        """Opens the add-song popup and types into its (already focused) search box."""
        self.page.get_by_role("button", name="Add song").click()
        self.page.keyboard.type(text)
        return self.dialog

    def add_from_library(self, title: str, label: str, video: str | None = None) -> None:
        self.search_song(title)
        self.dialog.get_by_role("option").first.click()  # the exact title is listed first
        self._finish_add(label, video)

    def add_new_song(self, title: str, label: str | None = None, before_click=None) -> None:
        """Adds a song that isn't in the library yet (title only). before_click runs while the
        "Add as new song" option is showing (used for screenshots)."""
        self.search_song(title)
        option = self.dialog.get_by_role("option", name=f"Add “{title}” as new song")
        expect(option).to_be_visible()
        if before_click:
            before_click()
        option.click()
        expect(self.dialog.get_by_label("Song title")).to_have_value(title)
        self._finish_add(label)

    def _finish_add(self, label: str | None, video: str | None = None) -> None:
        if label:
            self.dialog.get_by_label("Label").fill(label)
        if video:
            self.dialog.get_by_label("YouTube link").fill(video)
        self.dialog.get_by_role("button", name="Add to lineup").click()
        expect(self.dialog).to_have_count(0)

    # ---- Changing the lineup ----

    def drag_row(self, source: int, target: int) -> None:
        """Drags row `source` by its handle onto row `target` with the real mouse (0-based)."""
        a = self.rows.nth(source).locator(".drag-handle").bounding_box()
        b = self.rows.nth(target).bounding_box()
        mouse = self.page.mouse
        mouse.move(a["x"] + a["width"] / 2, a["y"] + a["height"] / 2)
        mouse.down()
        mouse.move(a["x"] + a["width"] / 2, a["y"] + a["height"] / 2 - 10, steps=3)
        mouse.move(b["x"] + 20, b["y"] + 5, steps=15)
        mouse.up()

    def swap_song(self, position: int, new_title: str) -> None:
        """Replaces the song at a lineup position (1-based) through its edit popup."""
        self.page.get_by_role("button", name=f"Edit song {position}").click()
        self.dialog.get_by_role("button", name="Change song").click()
        self.page.keyboard.type(new_title)
        self.dialog.get_by_role("option").first.click()
        self.dialog.get_by_role("button", name="Save").click()
        expect(self.dialog).to_have_count(0)

    def open_song(self, title: str) -> None:
        self.lineup.get_by_text(title, exact=True).click()
        self.page.wait_for_url(lambda u: "/admin/songs/" in u)

    # ---- Sidebar ----

    def sidebar_width(self) -> float:
        self.page.wait_for_timeout(300)  # the width animates
        return self.sidebar.bounding_box()["width"]

    def expand_sidebar(self) -> None:
        self.page.get_by_role("button", name="Expand sidebar").click()

    def collapse_sidebar(self) -> None:
        self.page.get_by_role("button", name="Collapse sidebar").click()

    # ---- Exports ----

    def download(self, test_id: str, folder: Path) -> Path:
        with self.page.expect_download() as d:
            self.page.get_by_test_id(test_id).click()
        path = folder / d.value.suggested_filename
        d.value.save_as(path)
        return path

    def download_slides(self, folder: Path) -> Path:
        return self.download("download-pptx", folder)

    def download_chord_packet(self, folder: Path) -> Path:
        return self.download("chord-packet", folder)  # every song has chords: downloads directly

    def open_print_lyrics(self) -> Page:
        with self.page.context.expect_page() as new_tab:
            self.page.get_by_test_id("print-lyrics").click()
        return new_tab.value
