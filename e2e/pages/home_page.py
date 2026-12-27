"""Admin home: the list of events."""

from playwright.sync_api import Page, expect

from pages.common import wait_for_id_in_url


class HomePage:
    def __init__(self, page: Page):
        self.page = page

    def open(self) -> "HomePage":
        self.page.goto("/admin")
        return self

    def create_event(self, name: str, date: str, time: str, playlist: str, event_type: str = "Mass") -> int:
        """Fills the "+ New event" popup and returns the new event's id (the app opens its page)."""
        self.page.get_by_role("button", name="+ New event").click()
        dialog = self.page.locator("dialog[open]")
        dialog.get_by_label("Name").fill(name)
        dialog.get_by_label("Type").fill(event_type)
        dialog.get_by_label("Date").fill(date)
        dialog.get_by_label("Time").fill(time)
        dialog.get_by_label("YouTube playlist link").fill(playlist)
        dialog.get_by_role("button", name="Create event").click()
        return wait_for_id_in_url(self.page)

    def duplicate_event(self, name: str, date: str, new_date: str) -> int:
        """Duplicates an event from its row, with a new date. Returns the copy's id."""
        self.page.get_by_role("button", name=f"Duplicate {name} {date}").click()
        dialog = self.page.locator("dialog[open]")
        expect(dialog.get_by_label("Name")).to_have_value(name)
        dialog.get_by_label("Date").fill(new_date)
        dialog.locator("button.primary").click()
        return wait_for_id_in_url(self.page)
