"""Lyric chunking rule shared by slides, print and previews.

Mirrored in frontend/src/lyrics.ts; both are tested against shared/lyrics_chunk_fixtures.json.
"""


def chunk_lyrics(text: str) -> list[str]:
    """Split lyrics into chunks (slides / stanzas).

    A blank or whitespace-only line starts a new chunk. Trailing whitespace is
    trimmed from each line, leading indentation is kept, empty chunks are dropped.
    """
    lines = text.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    chunks: list[str] = []
    current: list[str] = []
    for line in lines:
        if line.strip() == "":
            if current:
                chunks.append("\n".join(current))
                current = []
        else:
            current.append(line.rstrip())
    if current:
        chunks.append("\n".join(current))
    return chunks
