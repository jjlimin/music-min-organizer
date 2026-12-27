"""Lyrics are split into slides the same way in Python and TypeScript (shared fixtures)."""

import json
from pathlib import Path

import pytest

from app.lyrics import chunk_lyrics

FIXTURES = json.loads(
    (Path(__file__).resolve().parents[3] / "shared" / "lyrics_chunk_fixtures.json").read_text("utf-8")
)


@pytest.mark.parametrize("fixture", FIXTURES, ids=[f["name"] for f in FIXTURES])
def test_chunk_lyrics_matches_shared_fixtures(fixture):
    assert chunk_lyrics(fixture["input"]) == fixture["chunks"]
