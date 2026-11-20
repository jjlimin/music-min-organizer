# Brainstorm: Music Ministry Organizer

_Date: 2026-11-19_

## Problem

Music ministry / worship teams prepare for each event (mass, conference, worship night) by passing chord sheets, lyrics, and YouTube links around ad hoc. Practice and preparation would be smoother if one admin built the lineup in one place and everything the team needs — chords, lyrics, slides, reference videos, printouts — came from it automatically.

## Users

- **Admin** (music director / ministry lead): creates events, builds lineups, manages the song library, exports and prints.
- **Team members** (singers, musicians, music director): view the lineup before or during practice, especially when there are no printed copies. Read-only.

Single team for now.

## Goals

- Admin can create an event and build its lineup quickly by reusing songs.
- Team always has the current lineup on their phones, even while it's still a draft.
- Admin can print everything efficiently with minimal pages.
- Next event starts from a duplicate of a past one, not from scratch.

## v1 Scope

### Events
- Create an event (type: mass, conference, worship event, etc.) with date and name.
- Add lineup songs with free-form labels (Entrance, Offertory, Communion, Morning Worship, ...), in order.
- Event page holds a link to a YouTube playlist the admin builds manually on YouTube.
- Events are saved; admin can **duplicate** an event and edit it for the next one.
- Draft events are visible to the team.

### Song library
- Songs are stored once and reused across events.
- Each song has:
  - **Lyrics** as text (needed for slides and printing).
  - **Chord sheet** as an uploaded PDF or screenshot/image (sheets are found online, not written by the team).
  - **Default YouTube link** to a reference version.
- A lineup entry can override the YouTube link with a different version for that event.

### Team view
- Read-only **share link** (secret token URL), no member accounts.
- Mobile-friendly: lineup overview, then open each song individually to see lyrics, chord sheet, and YouTube link.

### Admin exports
- **Lyric slides**: preview in the app; download as PowerPoint (.pptx).
- **Condensed lyrics print packet** for singers: whole lineup in as few pages as possible while still readable (e.g., multi-column, tight spacing). Admin-only; team sees lyrics per song in the app instead.
- **Chord print packet** for the rhythm section: uploaded PDFs/images merged into one PDF in lineup order.

## Out of Scope (v1)

- Transposing chords / key changes.
- Typed chord charts (ChordPro etc.).
- Individual member accounts or roles beyond admin vs. viewer.
- Multiple teams / parishes.
- Live projecting slides from the app.
- Auto-creating YouTube playlists via the YouTube API.
- Public hosting (prototype runs locally first).

## Success Criteria

Admin can build next Sunday's mass lineup, duplicate it, share the link with the team, and print both packets (lyrics + chords) in **under 15 minutes**.

## Technical Direction

- **Run locally** as a prototype first.
- **Frontend:** React (Vite). User explicitly chose React over server templates.
- **Backend:** FastAPI.
- **Database:** SQLite (e.g., via SQLModel).
- **Uploads:** chord PDFs/images stored in a local folder.
- **PowerPoint:** `python-pptx`.
- **Chord packet:** merge with `pypdf` + `img2pdf`.
- **Condensed lyrics:** print-optimized page (print CSS) printed or saved to PDF from the browser — avoids hard-to-install PDF engines on Windows.
- **Auth:** simple admin password; team access via tokenized read-only link.

## Open Questions

- Admin login details: single shared admin password vs. one admin account? Can there be more than one admin?
- Slide style: one slide per verse/chorus? How should lyrics be split (blank lines as slide breaks)? Font size, background?
- Condensed lyrics layout: how many columns, minimum font size, include section labels and song order headers?
- Should share links be per event or one link for the whole team (showing all upcoming events)?
- Should lyrics mark sections (Verse, Chorus, Bridge) explicitly?
- Event types and lineup labels: fixed list, free text, or free text with suggestions?
- Duplicating: copy everything (songs, labels, overrides, playlist link) or let admin choose?
- Future hosting target and whether the church has a domain.

## Next Step

Write a spec (`create-spec`) covering the data model (Event, LineupItem, Song, attachments), user flows (create/duplicate event, build lineup, share, export), and API shape, then build the local prototype.
