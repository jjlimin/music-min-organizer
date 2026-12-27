import re

from playwright.sync_api import Page, expect


class LoginPage:
    def __init__(self, page: Page):
        self.page = page

    def log_in(self, password: str) -> None:
        self.page.fill("input[type=password]", password)
        self.page.click("text=Log in")
        expect(self.page).to_have_url(re.compile(r"/admin$"))
