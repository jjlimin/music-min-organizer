"""The admin's event page and add-song popup on a phone."""

from playwright.sync_api import expect

from pages.common import has_horizontal_scroll
from pages.event_page import EventPage
from pages.login_page import LoginPage
from support.data import PASSWORD


def test_event_page_fits_a_phone(phone_page, sunday_mass, artifacts, uid):
    phone_page.goto("/admin")
    LoginPage(phone_page).log_in(PASSWORD)
    event = EventPage(phone_page).open(sunday_mass.id)
    expect(event.rows).to_have_count(10)
    assert not has_horizontal_scroll(phone_page), "horizontal scroll on the admin event page"
    phone_page.screenshot(path=str(artifacts / "phone-event.png"), full_page=True)

    event.search_song("Song 01")
    expect(event.dialog.get_by_role("option").first).to_be_visible()
    phone_page.screenshot(path=str(artifacts / "phone-add-song.png"))
    phone_page.keyboard.press("Escape")
    expect(event.dialog).to_have_count(0)
