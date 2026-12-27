"""Startup refuses weak or example secrets and reads its settings from the environment."""

import pytest

from app.config import EXAMPLE_PASSWORD, EXAMPLE_SECRET, check_secrets, load_settings

GOOD_PASSWORD = "a-long-admin-password"


GOOD_SECRET = "x" * 43


def test_good_secrets_accepted():
    check_secrets(GOOD_PASSWORD, GOOD_SECRET)


@pytest.mark.parametrize(
    "password, secret, message",
    [
        ("", GOOD_SECRET, "must be set"),
        (GOOD_PASSWORD, "", "must be set"),
        (EXAMPLE_PASSWORD, GOOD_SECRET, "ADMIN_PASSWORD is too weak"),
        ("short-pass1", GOOD_SECRET, "ADMIN_PASSWORD is too weak"),  # 11 characters
        (GOOD_PASSWORD, EXAMPLE_SECRET, "SESSION_SECRET is too weak"),
        (GOOD_PASSWORD, "x" * 31, "SESSION_SECRET is too weak"),
    ],
)
def test_weak_or_example_secrets_rejected(password, secret, message):
    with pytest.raises(RuntimeError, match=message):
        check_secrets(password, secret)


def test_load_settings_rejects_example_values(monkeypatch):
    monkeypatch.setattr("app.config.load_dotenv", lambda *a, **k: None)
    monkeypatch.setenv("ADMIN_PASSWORD", EXAMPLE_PASSWORD)
    monkeypatch.setenv("SESSION_SECRET", EXAMPLE_SECRET)
    with pytest.raises(RuntimeError, match="too weak"):
        load_settings()


def test_load_settings_reads_flags(monkeypatch, tmp_path):
    monkeypatch.setattr("app.config.load_dotenv", lambda *a, **k: None)
    monkeypatch.setenv("ADMIN_PASSWORD", GOOD_PASSWORD)
    monkeypatch.setenv("SESSION_SECRET", GOOD_SECRET)
    monkeypatch.setenv("DATA_DIR", str(tmp_path))
    monkeypatch.setenv("COOKIE_SECURE", "true")
    monkeypatch.delenv("API_DOCS", raising=False)
    settings = load_settings()
    assert settings.cookie_secure is True
    assert settings.api_docs is False
