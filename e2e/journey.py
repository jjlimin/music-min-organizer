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

For the production setup behind Caddy on this computer (DOMAIN=localhost, Caddy's own
local certificate), add --insecure to accept that certificate:

    backend/.venv/Scripts/python e2e/journey.py --url https://localhost --data-dir <folder> --insecure

Steps (plans/project_spec.md 6.2, updated for plans/iteration1/feature_spec_ux-redesign.md):
 1. Log in; create 9 songs on the song page with lyrics, chord sheets (PDF / PNG / JPG) and
    YouTube links.
 2. Create "Sunday Mass" from the "+ New event" popup and land on its page. Add 10 labeled
    songs with the add-song popup: 8 from the library and 2 brand-new ones typed in (title
    only). Drag one song up. Then open each new song from the lineup and add its lyrics,
    chord sheet and YouTube link on the song page.
 3. Duplicate the event from the home screen; swap one song in its edit popup.
 4. Open the team link at phone size with no login; walk the lineup with Next.
 5. Download the PowerPoint and chord packet from the side panel (the team downloads the chord packet in step 4); print the lyrics packet.
 6. Take desktop and phone screenshots of the event page and the add-song popup.
Any native browser popup (alert / confirm / prompt) fails the run.
Then checks the database, uploads folder and every downloaded file.
"""

import argparse
import datetime as dt
import os
import socket
import sqlite3
import ssl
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
# --insecure: accept a certificate that isn't publicly trusted (Caddy's local one for localhost).
IGNORE_HTTPS_ERRORS = False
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
    def verse(v: int) -> str:
        return "\n".join(f"Verse {v}, line {i}: song {n} sings of grace" for i in range(1, 5))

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
            context = ssl._create_unverified_context() if IGNORE_HTTPS_ERRORS else None
            urllib.request.urlopen(base + "/login", timeout=1, context=context)
            return
        except OSError:
            time.sleep(0.2)
    raise RuntimeError(f"server at {base} did not respond")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--url", help="test an already-running server instead of starting one")
    parser.add_argument("--data-dir", type=Path, help="data folder used by that server (required with --url)")
    parser.add_argument("--insecure", action="store_true", help="accept a local, untrusted HTTPS certificate")
    args = parser.parse_args()
    global IGNORE_HTTPS_ERRORS
    IGNORE_HTTPS_ERRORS = args.insecure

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
    env = {**os.environ, "DATA_DIR": str(data_dir), "ADMIN_PASSWORD": PASSWORD, "SESSION_SECRET": "e2e-session-secret-0123456789abcdef"}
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


# Songs 07 and 10 are typed into the add-song popup as new songs (title only) and filled in later.
NEW_SONGS = {7, 10}
# Label changed on the song page when song 07 is filled in from the lineup.
NEW_LABELS = {7: "Memorial Acclamation (sung)"}


NATIVE_DIALOGS: list[str] = []


def no_native_dialogs(page) -> None:
    """The app must only use its own popups. Any alert/confirm/prompt is dismissed (so the page
    doesn't hang), recorded, and fails the journey in the final checks."""
    def record(dialog) -> None:
        NATIVE_DIALOGS.append(f"{dialog.type}: {dialog.message}")
        print(f"   FAIL  native browser {dialog.type} appeared: {dialog.message!r}")
        dialog.dismiss()
    page.on("dialog", record)


def fill_song_page(page, song: dict, files_dir: Path, n: int) -> None:
    """On a song's page: author, YouTube link and lyrics, save, then upload its chord sheet."""
    path, pages = make_chord_file(files_dir, n)
    page.get_by_label("Author / artist").fill(f"Composer {n}")
    page.get_by_label("YouTube link (default version)").fill(song["video"])
    page.get_by_label("Lyrics").fill(song["lyrics"])
    page.click("button:has-text('Save')")
    page.wait_for_url(lambda u: u.rsplit("/", 1)[-1].isdigit())
    expect(page.get_by_text("Unsaved changes")).to_have_count(0)
    page.get_by_test_id("chord-input").set_input_files(str(path))
    expect(page.locator("text=Chord sheet uploaded")).to_be_visible()
    song["id"] = int(page.url.rsplit("/", 1)[1])
    song["pages"] = pages


def fill_song_from_lineup(page, song: dict, files_dir: Path, n: int, label: str, new_label: str, event_url: str) -> None:
    """Song page opened from a lineup row: upload chords, fill it in, change the row's label,
    then Save goes back to the event page."""
    path, pages = make_chord_file(files_dir, n)
    song["id"] = int(page.url.split("?")[0].rsplit("/", 1)[1])
    song["pages"] = pages
    page.get_by_test_id("chord-input").set_input_files(str(path))
    expect(page.locator("text=Chord sheet uploaded")).to_be_visible()
    label_field = page.get_by_label("Label in Sunday Mass")
    expect(label_field).to_have_value(label)
    label_field.fill(new_label)
    page.get_by_label("Author / artist").fill(f"Composer {n}")
    page.get_by_label("YouTube link (default version)").fill(song["video"])
    page.get_by_label("Lyrics").fill(song["lyrics"])
    page.click("button:has-text('Save')")
    page.wait_for_url(event_url)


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
        ctx = browser.new_context(viewport={"width": 1280, "height": 900}, accept_downloads=True, ignore_https_errors=IGNORE_HTTPS_ERRORS)
        page = ctx.new_page()
        no_native_dialogs(page)
        shots = downloads.parent / "screenshots"
        shots.mkdir(exist_ok=True)

        print("1. Log in and build the song library")
        page.goto(base + "/admin")
        expect(page).to_have_url(base + "/login")
        page.fill("input[type=password]", PASSWORD)
        page.click("text=Log in")
        expect(page).to_have_url(base + "/admin")
        for n in range(1, 12):
            song = {"id": None, "title": f"Song {n:02d}", "lyrics": lyrics_for(n), "pages": 0,
                    "video": f"https://www.youtube.com/watch?v=song{n}"}
            songs.append(song)
            if n in NEW_SONGS:
                continue  # added later from the event page
            page.goto(base + "/admin/songs/new")
            page.get_by_label("Title").fill(song["title"])
            fill_song_page(page, song, files_dir, n)
        print(f"   {len(songs) - len(NEW_SONGS)} songs created on the song page")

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
            page.keyboard.type(songs[i]["title"])  # search box is focused: type without clicking
            if i + 1 in NEW_SONGS:
                new_option = dialog.get_by_role("option", name=f"Add “{songs[i]['title']}” as new song")
                expect(new_option).to_be_visible()
                if i == 6:
                    page.screenshot(path=str(shots / "desktop-add-song.png"))
                new_option.click()
                expect(dialog.get_by_label("Song title")).to_have_value(songs[i]["title"])
            else:
                dialog.get_by_role("option").first.click()  # exact match comes first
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

        print("   fill in the two new songs from the lineup (Save goes back to the event)")
        mass_url = f"{base}/admin/events/{mass_id}"
        for n in sorted(NEW_SONGS):
            song = songs[n - 1]
            page.get_by_test_id("lineup").get_by_text(song["title"], exact=True).click()
            page.wait_for_url(lambda u: "/admin/songs/" in u)
            expect(page.get_by_label("Lyrics")).to_have_value("")  # created with the title only
            fill_song_from_lineup(page, song, files_dir, n, LABELS[n - 1], NEW_LABELS.get(n, LABELS[n - 1]), mass_url)
            expect(rows).to_have_count(10)
        expect(page.get_by_test_id("lineup")).to_contain_text(NEW_LABELS[7])
        print("   sidebar expands and collapses")
        page.get_by_role("button", name="Expand sidebar").click()
        page.wait_for_timeout(300)  # width animates
        assert page.locator(".sidebar").bounding_box()["width"] >= 180
        page.get_by_role("button", name="Collapse sidebar").click()
        page.wait_for_timeout(300)
        assert page.locator(".sidebar").bounding_box()["width"] < 100
        page.screenshot(path=str(shots / "desktop-event.png"), full_page=True)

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

        print("   delete a song that is in a lineup: it leaves the library and the lineup")
        page.get_by_role("button", name="Add song").click()
        dialog = page.locator("dialog[open]")
        page.keyboard.type("Throwaway")
        dialog.get_by_role("option", name="Add “Throwaway” as new song").click()
        dialog.get_by_role("button", name="Add to lineup").click()
        expect(page.get_by_test_id("lineup").locator("li")).to_have_count(11)
        page.get_by_test_id("lineup").get_by_text("Throwaway", exact=True).click()
        page.get_by_role("button", name="Delete song").click()
        dialog = page.locator("dialog[open]")
        expect(dialog).to_contain_text("from the lineup of 1 event")
        dialog.get_by_role("button", name="Delete song").click()
        page.wait_for_url(f"{base}/admin/events/{copy_id}")
        expect(page.get_by_test_id("lineup").locator("li")).to_have_count(10)

        print("4. Team link on a phone, no login")
        page.goto(base + "/admin/settings")
        link = page.get_by_test_id("team-link").inner_text()
        phone = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, ignore_https_errors=IGNORE_HTTPS_ERRORS)
        t = phone.new_page()
        no_native_dialogs(t)
        t.goto(link)
        expect(t.get_by_test_id("team-upcoming").locator("li")).to_have_count(2)
        expect(t.get_by_test_id("team-upcoming").locator(".badge.draft")).to_have_count(2)
        t.get_by_test_id("team-upcoming").locator(f"a[href$='/events/{mass_id}']").click()
        expect(t.get_by_test_id("team-lineup").locator("li")).to_have_count(10)
        assert t.evaluate("document.documentElement.scrollWidth") <= 390, "horizontal scroll on team event page"
        with t.expect_download() as d:
            t.get_by_test_id("chord-packet").click()  # all songs have chords: downloads directly
        team_chords_path = downloads / ("team_" + d.value.suggested_filename)
        d.value.save_as(team_chords_path)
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
        print("   team sidebar: song library and settings, read-only")
        t.get_by_role("link", name="Songs").click()
        expect(t.get_by_test_id("team-songs").locator("li")).to_have_count(11)
        expect(t.get_by_text("New song")).to_have_count(0)
        t.get_by_test_id("team-songs").get_by_text(songs[2]["title"], exact=True).click()
        expect(t.locator("h1")).to_have_text(songs[2]["title"])
        expect(t.get_by_test_id("team-lyrics")).to_contain_text("Verse 1, line 1")
        t.get_by_role("link", name="Settings").click()
        expect(t.get_by_test_id("team-link")).to_have_text(link)
        expect(t.get_by_text("Make a new link")).to_have_count(0)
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
        no_native_dialogs(printable)
        expect(printable.get_by_test_id("print-song")).to_have_count(10)
        printable.emulate_media(media="print")
        lyrics_path = downloads / "lyrics.pdf"
        printable.pdf(path=str(lyrics_path), format="Letter", print_background=True)

        print("6. Screenshots on a phone-size screen")
        admin_phone = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, ignore_https_errors=IGNORE_HTTPS_ERRORS)
        m = admin_phone.new_page()
        no_native_dialogs(m)
        m.goto(base + "/admin")
        m.fill("input[type=password]", PASSWORD)
        m.click("text=Log in")
        expect(m).to_have_url(base + "/admin")
        m.goto(f"{base}/admin/events/{mass_id}")
        expect(m.get_by_test_id("lineup-row")).to_have_count(10)
        assert m.evaluate("document.documentElement.scrollWidth") <= 390, "horizontal scroll on phone (admin)"
        m.screenshot(path=str(shots / "phone-event.png"), full_page=True)
        m.get_by_role("button", name="Add song").click()
        m.keyboard.type("Song 1")
        expect(m.locator("dialog[open]").get_by_role("option").first).to_be_visible()
        m.screenshot(path=str(shots / "phone-add-song.png"))
        m.keyboard.press("Escape")
        expect(m.locator("dialog[open]")).to_have_count(0)
        print(f"   screenshots in {shots}")
        browser.close()

    print("Checking saved data and files")
    con = sqlite3.connect(data_dir / "app.db")
    events = con.execute("select count(*) from event").fetchone()[0]
    song_rows = con.execute("select title, lyrics, chord_file_path from song order by title").fetchall()
    items = con.execute("select count(*) from lineup_item").fetchone()[0]
    orig = con.execute("select song_id from lineup_item where event_id=? order by position", (mass_id,)).fetchall()
    orig_labels = [r[0] for r in con.execute("select label from lineup_item where event_id=? order by position", (mass_id,))]
    dup = con.execute("select song_id, label from lineup_item where event_id=? order by position", (copy_id,)).fetchall()
    con.close()
    uploads = list((data_dir / "uploads").iterdir())
    slides = len(Presentation(pptx_path).slides)
    chord_pages = len(PdfReader(chords_path).pages)
    team_chord_pages = len(PdfReader(team_chords_path).pages)
    lyric_pages = len(PdfReader(lyrics_path).pages)
    expected_slides = sum(1 + chunks(s["lyrics"]) for s in order)
    expected_chord_pages = sum(s["pages"] for s in order)

    checks = [
        ("11 songs saved, none duplicated", [r[0] for r in song_rows] == [s["title"] for s in songs], len(song_rows)),
        ("songs added as new have lyrics and chords now",
         all(r[1] and r[2] for r in song_rows if int(r[0][-2:]) in NEW_SONGS), [r[0] for r in song_rows if int(r[0][-2:]) in NEW_SONGS]),
        ("no native browser popups", not NATIVE_DIALOGS, NATIVE_DIALOGS or "none"),
        ("2 events saved", events == 2, events),
        ("20 lineup items saved", items == 20, items),
        ("label changed on the song page was saved", NEW_LABELS[7] in orig_labels, orig_labels),
        ("original lineup in reordered order", [r[0] for r in orig] == [s["id"] for s in order], orig),
        ("copy has swapped last song", dup[9] == (songs[10]["id"], "Recessional") and [r[0] for r in dup[:9]] == [s["id"] for s in order[:9]], dup),
        ("11 chord files in uploads", len(uploads) == 11, len(uploads)),
        (f"PowerPoint has {expected_slides} slides", slides == expected_slides, slides),
        (f"chord packet has {expected_chord_pages} pages", chord_pages == expected_chord_pages, chord_pages),
        (f"team chord packet has {expected_chord_pages} pages", team_chord_pages == expected_chord_pages, team_chord_pages),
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
