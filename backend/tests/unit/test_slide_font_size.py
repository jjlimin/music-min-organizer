"""Slide font size shrinks for long lyrics but never below a readable minimum."""

from app.exports.slides import font_size_for


def test_font_size_bounds():
    assert font_size_for("Short") == 66
    assert font_size_for("\n".join(["line"] * 12)) == 34
    assert font_size_for("x" * 200) == 34  # never below the readable minimum
