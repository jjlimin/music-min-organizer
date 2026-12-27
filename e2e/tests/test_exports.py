"""Downloads from an event's side panel: PowerPoint, chord packet, printable lyrics."""

from playwright.sync_api import expect
from pptx import Presentation
from pypdf import PdfReader

from pages.event_page import EventPage
from support.data import chunks


def test_slides_chord_packet_and_lyrics_print(admin_page, sunday_mass, artifacts):
    event = EventPage(admin_page).open(sunday_mass.id)
    expect(event.rows).to_have_count(10)

    slides = Presentation(event.download_slides(artifacts)).slides
    assert len(slides) == sum(1 + chunks(s.lyrics) for s in sunday_mass.songs)  # title slide + lyrics

    chords = PdfReader(event.download_chord_packet(artifacts))
    assert len(chords.pages) == sum(s.pages for s in sunday_mass.songs)

    printable = event.open_print_lyrics()
    expect(printable.get_by_test_id("print-song")).to_have_count(10)
    printable.emulate_media(media="print")
    printable.pdf(path=str(artifacts / "lyrics.pdf"), format="Letter", print_background=True)
    assert len(PdfReader(artifacts / "lyrics.pdf").pages) <= 3  # 10 songs fit on 3 pages
