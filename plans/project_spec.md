# Project Spec: Music Ministry Organizer

_Source: [brainstorm_music-ministry-organizer.md](brainstorm_music-ministry-organizer.md) · Date: 2026-11-19 · Status: draft_

## 1. Summary

A local web app for a single music ministry / worship team. The admin builds event lineups (mass, conference, worship night) from a reusable song library, shares one read-only team link, and exports slides (PowerPoint), a condensed lyrics print packet, and a merged chord packet. Past events are duplicated to start the next one.

Repository state (observed): empty except `plans/`. Not a git repo. Local tooling: Python 3.12.6, Node 22.14.0, Windows 11.

## 2. Users and Problem

| User | Needs |
|---|---|
| Admin (music director / ministry lead) | Build lineups fast by reusing songs; print everything in few pages; reuse past events. |
| Team (singers, musicians, music director) | See the current lineup on their phone before/during practice, even as a draft; read lyrics, view chord sheet, open reference video per song. Read-only. |

Problem: chords, lyrics and YouTube links are scattered and re-sent every event; printing is manual and wasteful.

## 3. v1 Scope

### 3.1 Song library (admin)
- Create, edit, search (by title), delete songs.
- Fields: title (required), author/artist (optional), lyrics (text), default YouTube URL (optional), chord sheet (one uploaded file: PDF, PNG or JPG; optional, replaceable).
- Lyrics editor with **live slide preview**: blank line = slide break. Preview shows the slides side by side with the text; admin clicks the gap between two lines in the preview to insert a break, or clicks an existing break to remove it (edits the text's blank lines). Breaks are saved with the song.
- Delete is blocked while the song is used in any event (message lists the events).

### 3.2 Events (admin)
- Create, edit, delete events. Fields: name (required), event type (free text with suggestions), date (required), time (optional), location (optional), notes (optional), YouTube playlist URL (optional, built by admin on YouTube), status: Draft / Final.
- Lineup: ordered list of items. Each item: label (free text with suggestions, e.g. Entrance, Offertory, Communion, Morning Worship), song (picked from library, with "create new song" inline), optional YouTube URL override (a different version for this event), optional note.
- Add, remove, reorder (drag or up/down buttons) lineup items. Same song may appear twice.
- **Duplicate event**: copies all fields and lineup items (labels, songs, order, overrides, notes, playlist URL); a dialog asks for the new event's name (prefilled with the original) and date (required); the copy gets status Draft. Songs are referenced, not copied.
- Suggestions for event type and labels: built-in list (Mass parts: Entrance, Gloria, Responsorial Psalm, Gospel Acclamation, Offertory, Holy, Memorial Acclamation, Amen, Lamb of God, Communion, Recessional; worship: Opening, Praise, Worship, Morning Worship, Closing) plus values used before.

### 3.3 Team view (read-only, via share link)
- One team link: `/t/<token>`. Shows upcoming events (date ≥ today, soonest first) and a collapsed list of past events. Draft events visible with a "Draft" badge.
- Event page: name, type, date/time/location, notes, playlist link, lineup (label + song title + author).
- Song page (from lineup): lyrics (readable on phone, large text), chord sheet (images inline; PDFs inline where supported with an "Open PDF" fallback), YouTube link (override if set, else song default), item note. Prev/next buttons through the lineup.
- No editing, no admin data, no exports in team view.
- Admin can **regenerate** the token; the old link stops working.

### 3.4 Exports (admin only)
- **Slides (.pptx)**: per event, in lineup order: one title slide per song (label + title), then one slide per lyric chunk (blank-line splits). 16:9, white text on black, font size chosen by heuristic from the longest chunk (min 28pt). Downloaded file name: `<date>_<event-name>_slides.pptx`.
- **Slide preview in app**: same chunks rendered as slide-shaped cards on the event page (no live projecting).
- **Condensed lyrics packet**: print-optimized page (print CSS) for the event: header with event name/date and the lineup list, then all songs as "Label — Title" + lyrics, multi-column, stanzas never split across columns/pages. Admin controls: columns (1–3, default 2) and font size (9–12pt, default 10.5pt). Printed or saved as PDF from the browser. Not visible to the team.
- **Chord packet (.pdf)**: all lineup chord sheets merged in lineup order (images converted to pages). Songs with no chord sheet are skipped and listed as a warning before download.

### 3.5 Admin access
- Single admin password from `ADMIN_PASSWORD` in `.env`. Login sets a signed, httpOnly session cookie. All admin routes and APIs require it.

## 4. Out of Scope (v1)

Transposing / key changes; typed chord charts (ChordPro); member accounts or more than one admin role; multiple teams; live projecting; YouTube API playlist creation; public hosting; offline mode; per-event share links.

## 5. Technical Design (proposed)

### 5.1 Stack
- **Frontend**: React + TypeScript via Vite, React Router, TanStack Query for API data, plain CSS (CSS modules) with print stylesheet. Drag-and-drop reorder via `@dnd-kit` **(research needed: confirm current version/API)**.
- **Backend**: FastAPI, SQLModel on SQLite (`data/app.db`), uploads in `data/uploads/`.
- **Exports**: `python-pptx` (slides), `pypdf` + `img2pdf` + `Pillow` (chord packet; Pillow converts PNG with alpha / other modes to RGB first, since img2pdf rejects alpha channels).
- **Sessions**: `itsdangerous`-signed cookie (or Starlette `SessionMiddleware`).
- **PDF display in team view**: browser-native embed with "Open PDF" fallback; `pdf.js` only if phones render poorly **(research needed)**.
- Dev run: `uvicorn` on :8000, Vite on :5173 proxying `/api` → :8000. Optional later: FastAPI serves built frontend for a single-process run.

### 5.2 Layout
```
backend/   app/main.py, models.py, db.py, auth.py, routers/{songs,events,team,exports,auth}.py, exports/{pptx.py,chords.py,slides.py}; tests/
frontend/  src/{pages,components,api}/ ; vite.config.ts
data/      app.db, uploads/   (gitignored)
.env.example  ADMIN_PASSWORD=, SESSION_SECRET=
```

### 5.3 Data model
_Full explanation with diagram and examples: [db_design.md](db_design.md)._

- **Song**: id, title, author, lyrics (text; blank lines = slide/stanza breaks), youtube_url, chord_file_path, chord_file_mime, chord_file_name, created_at, updated_at.
- **Event**: id, name, event_type, date, time, location, notes, playlist_url, status (`draft`|`final`), created_at, updated_at.
- **LineupItem**: id, event_id (FK, cascade delete), song_id (FK, restrict), position (int), label, youtube_url_override, note.
- **Setting**: key, value — holds `team_token` (random 32-byte URL-safe).

Lyric chunking (one shared function, backend; mirrored in frontend for live preview): normalize line endings, split on one-or-more blank lines, trim, drop empty chunks.

### 5.4 API (all JSON unless noted; `/api/admin/*` requires session)
| Method & path | Purpose |
|---|---|
| POST `/api/auth/login`, POST `/api/auth/logout`, GET `/api/auth/me` | Admin session |
| GET/POST `/api/admin/songs`, GET/PUT/DELETE `/api/admin/songs/{id}` | Song CRUD (`?q=` search); DELETE → 409 with event list if in use |
| PUT/DELETE `/api/admin/songs/{id}/chord-file` (multipart) | Upload/replace/remove chord sheet; 415 for unsupported type, 413 over 20 MB |
| GET/POST `/api/admin/events`, GET/PUT/DELETE `/api/admin/events/{id}` | Event CRUD; GET includes lineup |
| PUT `/api/admin/events/{id}/lineup` | Replace whole lineup (ordered items) — simple and handles reorder |
| POST `/api/admin/events/{id}/duplicate` | Returns new event |
| GET `/api/admin/suggestions` | Event types + labels (built-in + used) |
| GET `/api/admin/events/{id}/export/slides.pptx` | PPTX download |
| GET `/api/admin/events/{id}/export/chords.pdf` | Merged PDF; `X-Missing-Chords` header / preflight GET `/export/chords/check` lists missing |
| GET `/api/admin/team-link`, POST `/api/admin/team-link/regenerate` | Share link |
| GET `/api/team/{token}/events`, `/api/team/{token}/events/{id}`, `/api/team/{token}/songs/{id}/chord-file` | Read-only team data; 404 for bad token |
| GET `/api/admin/songs/{id}/chord-file` | Admin view of chord file |

Condensed lyrics packet is a frontend route (`/admin/events/:id/print`) using event data + print CSS; no backend export.

### 5.5 Frontend routes
Admin: `/login`, `/admin` (events list: upcoming/past, New, Duplicate), `/admin/events/:id` (details, lineup editor, slide preview, export buttons), `/admin/events/:id/print`, `/admin/songs`, `/admin/songs/:id` (editor + live slide preview + chord upload), `/admin/settings` (team link copy/regenerate).
Team: `/t/:token`, `/t/:token/events/:id`, `/t/:token/events/:id/items/:itemId`.

## 6. Verification: Success and Proof

**Successful outcome**: on a fresh local run, the admin builds next Sunday's mass lineup, duplicates it, shares the team link, the team sees lyrics/chords/videos per song on a phone-size screen, and the admin downloads slides and prints both packets — in under 15 minutes.

### 6.1 Criteria and checks (planned — none run yet)
| # | Criterion | Method | Pass result |
|---|---|---|---|
| 1 | App starts locally | Terminal: start backend + frontend per README | Both serve; `/login` loads; DB and uploads dir created |
| 2 | Admin auth enforced | HTTP calls without cookie to `/api/admin/*` | 401; with login → 200; wrong password → 401 |
| 3 | Song CRUD + chord upload | Backend tests (pytest + TestClient) and browser | Song row saved; file in `data/uploads/`; PNG-with-alpha, JPG, PDF accepted; `.txt` → 415; >20 MB → 413 |
| 4 | Lyric chunking | Unit tests | Blank-line splitting, CRLF input, multiple blank lines, trailing spaces → expected chunks; frontend and backend give identical chunks for shared fixtures |
| 5 | Slide break editing via preview | Browser | Clicking gap inserts break; clicking break removes it; saved lyrics reflect change after reload |
| 6 | Event + lineup | Browser + tests | Items saved with labels, order, overrides; reorder persists after reload; same song twice allowed |
| 7 | Duplicate | Test + browser | New event has identical lineup (labels, songs, order, overrides, notes, playlist), status Draft, different id; editing copy doesn't change original |
| 8 | Song delete guard | Test | Deleting in-use song → 409 listing events; unused song deletes |
| 9 | Team link | Browser at 390×844 viewport | `/t/<token>` lists upcoming events incl. Draft badge; song page shows lyrics, chord sheet, correct YouTube link (override wins); no edit/export controls; bad token → not-found page |
| 10 | Token regeneration | HTTP | Old token → 404, new token → 200 |
| 11 | PPTX export | Test opens file with `python-pptx` | Slide count = Σ(1 title + chunks) per item; text matches chunks in lineup order; 16:9 |
| 12 | Chord packet | Test opens file with `pypdf` | Page count = sum of PDF pages + 1 per image; order matches lineup; missing songs reported |
| 13 | Condensed lyrics packet | Playwright `page.pdf()` of print route (A4/Letter) | A typical 10-song mass with default settings fits in ≤ 3 pages; no stanza split across columns; font ≥ 9pt; team routes can't reach it |
| 14 | Data persists | Restart backend | Events, songs, files still present |

### 6.2 End-to-end proof of main journey
Agent drives the real UI with Playwright (or Claude in Chrome) against the running dev servers — no test-only endpoints:
1. Log in as admin. Create 10 songs (lyrics + chord files: mix of PDF, PNG, JPG; YouTube links).
2. Create "Sunday Mass" event with 10 labeled lineup items; set one YouTube override and playlist URL; reorder two items.
3. Duplicate it; change date and swap one song.
4. Copy team link; open in a fresh browser context (no admin cookie) at phone viewport; navigate lineup and song pages with prev/next.
5. Download PPTX and chord PDF; render print route to PDF.
Confirm side effects: rows in `data/app.db` (2 events, 20 lineup items), files in `data/uploads/`, downloaded `.pptx`/`.pdf` validated as in checks 11–13.

### 6.3 Failure cases
Wrong password; expired/regenerated token; unsupported or oversized upload; corrupted PDF upload (rejected at upload with clear error, via `pypdf` read check); event with no lineup (exports disabled with message); song with no lyrics (title slide only; omitted from lyrics packet with note); invalid YouTube URL (accept any http(s) URL, reject others).

### 6.4 Remains unverified without the user
- The **15-minute** timing and "readable" print quality — needs the admin to run it with real songs and a real printer.
- How chord PDFs display on the team's actual phones (iOS Safari vs Android Chrome).
- Whether the slide font heuristic looks right on the church's screen/projector.

## 7. Assumptions
- Single admin; one shared password is acceptable for a local prototype.
- Lyrics are typed/pasted by the admin; blank lines double as stanza separators for print and slide breaks.
- One chord file per song is enough (multi-page PDF allowed).
- Team view needs network access to the admin's machine (same Wi-Fi) during the prototype; real sharing to phones outside the LAN needs hosting later.
- English-only UI; letter/A4 both supported by browser print.

## 8. Open Questions
- Should print stanza breaks ever differ from slide breaks (e.g. a slide break inside a stanza)? v1 assumes no.
- Need multiple chord files per song (e.g. separate bass/guitar sheets)?
- Slide styling choices (background, font) — fixed in v1; configurable later?
- Hosting target for v2 (free tier vs church domain) and whether to move SQLite to Postgres then.
- `@dnd-kit` and `pdf.js` choices **(research needed)**.

## 9. Later (not v1)
Hosting + HTTPS; transposition with typed chords; member accounts; multiple teams; live projector mode; YouTube API playlists; song usage history ("last sung on").
