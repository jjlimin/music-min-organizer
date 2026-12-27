"""The admin area needs the admin password."""

import re

from playwright.sync_api import expect

from pages.login_page import LoginPage
from support.data import PASSWORD


def test_admin_area_redirects_to_login_then_opens(visitor_page):
    visitor_page.goto("/admin")
    expect(visitor_page).to_have_url(re.compile(r"/login$"))
    LoginPage(visitor_page).log_in(PASSWORD)
    expect(visitor_page.get_by_role("button", name="+ New event")).to_be_visible()
