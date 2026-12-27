"""Helpers shared by the page objects."""

from playwright.sync_api import Page


def id_from_url(page: Page) -> int:
    """The number at the end of the URL, e.g. 12 in /admin/events/12?tab=x."""
    return int(page.url.split("?")[0].rsplit("/", 1)[1])


def wait_for_id_in_url(page: Page) -> int:
    page.wait_for_url(lambda u: u.split("?")[0].rsplit("/", 1)[-1].isdigit())
    return id_from_url(page)


def has_horizontal_scroll(page: Page) -> bool:
    return page.evaluate("document.documentElement.scrollWidth > window.innerWidth")
