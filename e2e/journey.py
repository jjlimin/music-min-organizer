"""End-to-end check of the main journey, driven through the real UI with Playwright.

It starts its own server (built frontend + API) on a throwaway data folder, so your real
data in ./data is never touched.

    cd frontend && npm run build
    backend/.venv/Scripts/python e2e/journey.py      (Windows)
    backend/.venv/bin/python e2e/journey.py          (macOS / Linux)

To test an app that is already running (for example the Docker container), point it at
the URL and the data folder that server uses. The server must start with an EMPTY data
folder and use the password below (E2E_PASSWORD, default "e2e-password"):

    backend/.venv/Scripts/python e2e/journey.py --url http://127.0.0.1:8765 --data-dir <folder>

Steps (from plans/project_spec.md, section 6.2):
 1. Log in; create 11 songs with lyrics, chord sheets (PDF / PNG / JPG) and YouTube links.
 2. Create "Sunday Mass" from the "+ New event" popup; add 10 labeled songs (one YouTube
    override) with the add-song popup; drag one song up.
 3. Duplicate it for the next week from the home screen; swap one song in its edit popup.
 4. Open the team link at phone size with no login; walk the lineup with Next.
 5. Download the PowerPoint and chord packet; print the lyrics packet to PDF.
Then checks the database, uploads folder and every downloaded file.
"""

import argparse
import datetime as dt
import os
import socket
import sqlite3
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

from PIL import Image
from playwright.sync_api import expect, sync_playwright
from pptx import Presentation
from pypdf import PdfReader, PdfWriter

ROOT = Path(__file__).resolve().parents[1]
BACKEND = ROOT / "backend"
PASSWORD = os.environ.get("E2E_PASSWORD", "e2e-password")
LABELS = [
    "Entrance", "Gloria", "Responsorial Psalm", "Gospel Acclamation", "Offertory",
    "Holy", "Memorial Acclamation", "Lamb of God", "Communion", "Recessional",
]  # fmt: skip


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def lyrics_for(n: int) -> str:
    """Typical hymn: 3 verses + refrain, 4 lines each (about 20 lines)."""
    verse = lambda v: "\n".join(f"Verse {v}, line {i}: song {n} sings of grace" for i in range(1, 5))
    refrain = "\n".join(f"Refrain {i}: Alleluia, praise the Lord" for i in range(1, 5))
    return "\n\n".join([verse(1), refrain, verse(2), refrain, verse(3)])


def chunks(text: str) -> int:
    return len([c for c in text.split("\n\n") if c.strip()])


def make_chord_file(folder: Path, n: int) -> tuple[Path, int]:
    """Alternate PDF (1-2 pages), transparent PNG screenshot and JPG photo. Returns (path, pages)."""
    kind = n % 3
    if kind == 0:
        path = folder / f"song{n}.pdf"
        writer = PdfWriter()
        pages = 1 + n % 2
        for _ in range(pages):
            writer.add_blank_page(612, 792)
        writer.write(path)
        return path, pages
    if kind == 1:
        path = folder / f"song{n}.png"
        Image.new("RGBA", (800, 1100), (250, 250, 250, 180)).save(path)
        return path, 1
    path = folder / f"song{n}.jpg"
    Image.new("RGB", (1400, 900), (235, 235, 235)).save(path, "JPEG")
    return path, 1


def wait_until_up(base: str) -> None:
    for _ in range(150):
        try:
            urllib.request.urlopen(base + "/login", timeout=1)
            return
        except OSError:
            time.sleep(0.2)
    raise RuntimeError(f"server at {base} did not respond")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--url", help="test an already-running server instead of starting one")
    parser.add_argument("--data-dir", type=Path, help="data folder used by that server (required with --url)")
    args = parser.parse_args()

    if args.url:
        if not args.data_dir:
            parser.error("--data-dir is required with --url")
        work = Path(tempfile.mkdtemp(prefix="mmo-e2e-"))
        (work / "files").mkdir()
        (work / "downloads").mkdir()
        started = time.time()
        wait_until_up(args.url.rstrip("/"))
        result = run_journey(args.url.rstrip("/"), args.data_dir, work / "files", work / "downloads")
        print(f"\nAll checks passed in {time.time() - started:.0f}s. Files kept in {work}")
        return result

    dist = ROOT / "frontend" / "dist" / "index.html"
    if not dist.is_file():
        print("Build the frontend first: cd frontend && npm run build")
        return 1

    work = Path(tempfile.mkdtemp(prefix="mmo-e2e-"))
    data_dir, files_dir, downloads = work / "data", work / "files", work / "downloads"
    files_dir.mkdir()
    downloads.mkdir()
    port = free_port()
    base = f"http://127.0.0.1:{port}"
    env = {**os.environ, "DATA_DIR": str(data_dir), "ADMIN_PASSWORD": PASSWORD, "SESSION_SECRET": "e2e-secret-value"}
    server = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "app.main:create_app", "--factory", "--port", str(port)],
        cwd=BACKEND, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    started = time.time()
    try:
        wait_until_up(base)
        result = run_journey(base, data_dir, files_dir, downloads)
    finally:
        server.terminate()
        server.wait(timeout=10)
    print(f"\nAll checks passed in {time.time() - started:.0f}s. Files kept in {work}")
    return result


def drag_row(page, handle, target) -> None:
    """Drag a lineup row by its handle onto another row with the real mouse."""
    a, b = handle.bounding_box(), target.bounding_box()
    page.mouse.move(a["x"] + a["width"] / 2, a["y"] + a["height"] / 2)
    page.mouse.down()
    page.mouse.move(a["x"] + a["width"] / 2, a["y"] + a["height"] / 2 - 10, steps=3)
    page.mouse.move(b["x"] + 20, b["y"] + 5, steps=15)
    page.mouse.up()


def run_journey(base: str, data_dir: Path, files_dir: Path, downloads: Path) -> int:
    today = dt.date.today()
    next_sunday = today + dt.timedelta(days=(6 - today.weekday()) or 7)
    songs: list[dict] = []

    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(viewport={"width": 1280, "height": 900}, accept_downloads=True)
        page = ctx.new_page()

        print("1. Log in and build the song library")
        page.goto(base + "/admin")
        expect(page).to_have_url(base + "/login")
        page.fill("input[type=password]", PASSWORD)
        page.click("text=Log in")
        expect(page).to_have_url(base + "/admin")
        for n in range(1, 12):
            title, lyrics = f"Song {n:02d}", lyrics_for(n)
            path, pages = make_chord_file(files_dir, n)
            page.goto(base + "/admin/songs/new")
            page.get_by_label("Title").fill(title)
            page.get_by_label("Author / artist").fill(f"Composer {n}")
            video = f"https://www.youtube.com/watch?v=song{n}"
            page.get_by_label("YouTube link (default version)").fill(video)
            page.get_by_label("Lyrics").fill(lyrics)
            page.click("button:has-text('Save')")
            page.wait_for_url(lambda u: u.rsplit("/", 1)[-1].isdigit())
            page.get_by_test_id("chord-input").set_input_files(str(path))
            expect(page.locator("text=Chord sheet uploaded")).to_be_visible()
            songs.append({"id": int(page.url.rsplit("/", 1)[1]), "title": title, "lyrics": lyrics, "pages": pages, "video": video})
        print(f"   {len(songs)} songs created")

        print("2. Create Sunday Mass, then give it 10 songs")
        page.goto(base + "/admin")
        page.get_by_role("button", name="+ New event").click()
        dialog = page.locator("dialog[open]")
        dialog.get_by_label("Name").fill("Sunday Mass")
        dialog.get_by_label("Type").fill("Mass")
        dialog.get_by_label("Date").fill(next_sunday.isoformat())
        dialog.get_by_label("Time").fill("09:00")
        dialog.get_by_label("YouTube playlist link").fill("https://www.youtube.com/playlist?list=PLsundaymass")
        dialog.get_by_role("button", name="Create event").click()
        page.wait_for_url(lambda u: u.rsplit("/", 1)[-1].isdigit())
        mass_id = int(page.url.rsplit("/", 1)[1])
        expect(page.get_by_role("heading", name="Sunday Mass")).to_be_visible()
        expect(page.get_by_text("No songs yet.")).to_be_visible()
        for i in range(10):
            page.get_by_role("button", name="Add song").click()
            dialog = page.locator("dialog[open]")
            page.keyboard.type(songs[i]["title"])  # search box is focused; exact match is the first option
            dialog.get_by_role("option").first.click()
            dialog.get_by_label("Label").fill(LABELS[i])
            if i == 1:
                dialog.get_by_label("YouTube link").fill("https://youtu.be/gloria-live")
            dialog.get_by_role("button", name="Add to lineup").click()
            expect(dialog).to_have_count(0)
        rows = page.get_by_test_id("lineup-row")
        expect(rows).to_have_count(10)
        # Reorder by dragging: Holy (6) above Offertory (5).
        drag_row(page, rows.nth(5).locator(".drag-handle"), rows.nth(4))
        expect(rows.nth(4)).to_contain_text(songs[5]["title"])
        page.reload()
        expect(rows.nth(4)).to_contain_text(songs[5]["title"])
        order = [songs[i] for i in (0, 1, 2, 3, 5, 4, 6, 7, 8, 9)]

        print("3. Duplicate for next week (from the home screen) and swap one song")
        page.goto(base + "/admin")
        page.get_by_role("button", name=f"Duplicate Sunday Mass {next_sunday.isoformat()}").click()
        dialog = page.locator("dialog[open]")
        expect(dialog.get_by_label("Name")).to_have_value("Sunday Mass")
        copy_date = (next_sunday + dt.timedelta(days=7)).isoformat()
        dialog.get_by_label("Date").fill(copy_date)
        dialog.locator("button.primary").click()
        page.wait_for_url(lambda u: u.rsplit("/", 1)[-1].isdigit())
        copy_id = int(page.url.rsplit("/", 1)[1])
        assert copy_id != mass_id
        expect(page.get_by_test_id("lineup").locator("li")).to_have_count(10)
        page.get_by_role("button", name="Edit song 10").click()
        dialog = page.locator("dialog[open]")
        dialog.get_by_role("button", name="Change song").click()
        page.keyboard.type(songs[10]["title"])
        dialog.get_by_role("option").first.click()
        dialog.get_by_role("button", name="Save").click()
        expect(dialog).to_have_count(0)
        expect(page.get_by_test_id("lineup").locator("li").nth(9)).to_contain_text(songs[10]["title"])

        print("4. Team link on a phone, no login")
        page.goto(base + "/admin/settings")
        link = page.get_by_test_id("team-link").inner_text()
        phone = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        t = phone.new_page()
        t.goto(link)
        expect(t.get_by_test_id("team-upcoming").locator("li")).to_have_count(2)
        expect(t.get_by_test_id("team-upcoming").locator(".badge.draft")).to_have_count(2)
        t.get_by_test_id("team-upcoming").locator(f"a[href$='/events/{mass_id}']").click()
        t.get_by_test_id("team-lineup").locator("li a").first.click()
        for i, song in enumerate(order):
            expect(t.locator("h1")).to_have_text(song["title"])
            expect(t.get_by_test_id("team-lyrics")).to_contain_text("Verse 1, line 1")
            expected_video = "https://youtu.be/gloria-live" if i == 1 else song["video"]
            expect(t.get_by_test_id("video-link")).to_have_attribute("href", expected_video)
            if i < len(order) - 1:
                t.locator(".prev-next a", has_text="→").click()
        t.get_by_role("tab", name="Chords").click()
        expect(t.locator(".chord-image img, .chord-pdf a").first).to_be_visible()
        assert t.evaluate("document.documentElement.scrollWidth") <= 390, "horizontal scroll on phone"
        assert t.request.get(base + "/api/admin/events").status == 401
        assert "Download" not in t.content()

        print("5. Downloads and print")
        page.goto(f"{base}/admin/events/{mass_id}")
        with page.expect_download() as d:
            page.get_by_test_id("download-pptx").click()
        pptx_path = downloads / d.value.suggested_filename
        d.value.save_as(pptx_path)
        with page.expect_download() as d:
            page.get_by_test_id("chord-packet").click()  # all songs have chords: downloads directly
        chords_path = downloads / d.value.suggested_filename
        d.value.save_as(chords_path)
        with ctx.expect_page() as new_tab:
            page.get_by_test_id("print-lyrics").click()
        printable = new_tab.value
        expect(printable.get_by_test_id("print-song")).to_have_count(10)
        printable.emulate_media(media="print")
        lyrics_path = downloads / "lyrics.pdf"
        printable.pdf(path=str(lyrics_path), format="Letter", print_background=True)
        browser.close()

    print("Checking saved data and files")
    con = sqlite3.connect(data_dir / "app.db")
    events = con.execute("select count(*) from event").fetchone()[0]
    items = con.execute("select count(*) from lineup_item").fetchone()[0]
    orig = con.execute("select song_id from lineup_item where event_id=? order by position", (mass_id,)).fetchall()
    dup = con.execute("select song_id, label from lineup_item where event_id=? order by position", (copy_id,)).fetchall()
    con.close()
    uploads = list((data_dir / "uploads").iterdir())
    slides = len(Presentation(pptx_path).slides)
    chord_pages = len(PdfReader(chords_path).pages)
    lyric_pages = len(PdfReader(lyrics_path).pages)
    expected_slides = sum(1 + chunks(s["lyrics"]) for s in order)
    expected_chord_pages = sum(s["pages"] for s in order)

    checks = [
        ("2 events saved", events == 2, events),
        ("20 lineup items saved", items == 20, items),
        ("original lineup in reordered order", [r[0] for r in orig] == [s["id"] for s in order], orig),
        ("copy has swapped last song", dup[9] == (songs[10]["id"], "Recessional") and [r[0] for r in dup[:9]] == [s["id"] for s in order[:9]], dup),
        ("11 chord files in uploads", len(uploads) == 11, len(uploads)),
        (f"PowerPoint has {expected_slides} slides", slides == expected_slides, slides),
        (f"chord packet has {expected_chord_pages} pages", chord_pages == expected_chord_pages, chord_pages),
        ("lyrics packet is 3 pages or fewer", lyric_pages <= 3, lyric_pages),
    ]
    failed = False
    for name, ok, value in checks:
        print(f"   {'PASS' if ok else 'FAIL'}  {name}  ({value})")
        failed |= not ok
    if failed:
        raise SystemExit(1)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
