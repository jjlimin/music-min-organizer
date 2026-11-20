from urllib.parse import urlparse


def clean_text(value: str | None) -> str | None:
    """Trim text; empty becomes None."""
    if value is None:
        return None
    value = value.strip()
    return value or None


def clean_url(value: str | None) -> str | None:
    """Accept empty or an http(s) URL; reject anything else."""
    value = clean_text(value)
    if value is None:
        return None
    parsed = urlparse(value)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise ValueError("must be a web link starting with http:// or https://")
    return value
