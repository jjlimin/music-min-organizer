# Feature Spec: Iteration 1 — Simpler Event & Song Flow

**Source:** [brainstorm_ux-redesign.md](brainstorm_ux-redesign.md) (feedback from real-user test)
**Date:** 2026-11-23
**Deadline:** None given

## Overview
> In testing, a real user found creating an event and building its lineup overwhelming. Everything sat on one long form, new songs were created through a native browser `prompt()`, and the only way to pick a song was a dropdown of an almost empty library. This iteration splits event creation from lineup building and puts every add or edit action in an in-app modal with clear Save and Cancel. It also gives the app a light pastel-purple look with an icon sidebar.

---

## 1. Product Requirements

### Who it's for and the job to be done
- **User:** the music director (admin), who is often not technical and has a small or empty song library.
- **Job to be done:** When planning a service, the admin wants to create the event quickly and then add songs, including songs not yet in the library, without filling in everything up front. That way the team gets a lineup early, and lyrics and chord sheets can come later.

### Requirements

**R1 — Theme**
- Light mode only. The background is a very light pastel purple, cards and surfaces are white or near-white, and primary (CTA) buttons are pastel purple with readable text (WCAG AA contrast).
- Remove the existing `prefers-color-scheme: dark` overrides.
- The theme applies to both admin and team (member) pages.

**R2 — Navigation**
- Desktop (≥ 768px): a fixed left **icon sidebar** replaces the admin top bar. It has Events (home), Songs and Settings, with Log out at the bottom. Each item has an icon plus a tooltip or short label, and the active item is highlighted.
- Mobile (< 768px): the same items appear in a **bottom tab bar**.
- Team pages keep their single destination (the event list). They get the new theme but no sidebar, since there is nothing to navigate between.

**R3 — Event creation**
- "+ New event" on the home screen opens a **modal** with event details only: name, type, date, time, location, status, playlist link and notes. There is no lineup.
- Create saves the event and **navigates straight to the new event's page**, which shows an empty lineup and an "Add song" button.
- The `/admin/events/new` full-page form is removed.

**R4 — Event page (admin)**
- The event page is read-only and **looks like the member's event page** (`TeamEvent`): header with name, status and meta, then notes, playlist and the lineup list.
- Each editable section has an **Edit button at its top right**:
  - **Details** (name, type, date, time, location, status, playlist, notes): opens the same form modal as creation.
  - **Lineup**: each row has its own edit control, which opens a modal for that item (label, YouTube override, note, change song, remove from lineup).
- **Delete event** moves into the Details modal as a danger action with an in-app confirmation.
- **No Duplicate button** on the event page. Duplicate stays on the home screen rows only, and already exists there.
- Lineup rows are **reordered by drag and drop** (no up/down buttons). Each row has a drag handle, and dropping a row saves the new order immediately.
- Every modal Save persists to the server immediately. There is no page-level "unsaved changes" state.

**R5 — Add-song modal**
- "Add song" on the event page opens a modal with the **search box focused**.
- Typing filters library songs by title (and author). The list shows matches, and the **last row always offers "Add '‹typed text›' as new song"** when the text is non-empty and doesn't exactly match an existing title.
- Picking an existing song, or choosing "add as new", leads to a short confirm step:
  - **Title** is prominent. It is read-only for an existing song and editable for a new one.
  - **Label**, **YouTube link** and **Note** are smaller secondary fields, optional, with label suggestions.
  - The primary button is "Add to lineup".
- For a new song, the app creates the song with the title only and appends it to the end of the lineup with the entered label, link and note.
- Lyrics, author and chord PDF are not asked for. The admin adds them later on the song page.
- Keyboard: arrow keys and Enter pick a result, and Esc closes the modal.

**R6 — Print & exports**
- Desktop: the existing exports panel (lyrics print, chord PDF, slides) appears in a **floating or sticky right-hand column** beside the event content.
- Mobile: it collapses into a single **"Print & export"** button that opens the panel in a modal or bottom sheet.
- The "save your changes first" blocking goes away, because there is no unsaved state any more. Exports still say "Add songs to the lineup first" when the lineup is empty.

**R7 — No native dialogs**
- Replace every `prompt()`, `alert()` and `confirm()` with in-app UI:
  - `LineupEditor` (create song) — replaced by R5;
  - event delete;
  - `SettingsPage` (copy link, regenerate link);
  - `SongEditPage` (remove chord sheet, delete song).
- Use a shared confirm-dialog component.

### UI/UX
- **Screens affected:** admin layout, home (Events) page, event page (rewritten), Songs and Settings pages (layout and theme only, plus R7), and team pages (theme only).
- **Modals:** a single shared modal component with a title, body, a Save/primary action and Cancel. It traps focus, closes on Esc and on backdrop click (only if nothing is typed, or after confirming), and uses the native `<dialog>` element as `DuplicateDialog` already does.
- Song titles in the admin lineup link to `/admin/songs/:id` so the admin can add lyrics and chords later.

### Edge Cases
| Scenario | Expected Behavior |
|----------|-------------------|
| Song library empty | The search shows only "Add '‹text›' as new song". Before any typing, it shows a hint like "Type a song title". |
| Typed title exactly matches an existing song (case-insensitive) | No "add as new" row. The existing song is highlighted, so no accidental duplicates. |
| Same song added twice to one event | Allowed, as today (e.g. a reprise). |
| Create-song or lineup save fails (network, validation) | The modal stays open with the inputs kept and an inline error. Nothing is half-added. |
| Drag-drop save fails | The list snaps back to the server order and an inline error shows. |
| Reorder on a touch device | Drag works by touch via the handle. Page scroll still works when not touching the handle. |
| New event created but no songs added | The event page shows an empty lineup with an "Add song" CTA, and exports show "Add songs to the lineup first". |
| Closing a modal with typed but unsaved input | Ask in-app "Discard changes?" (not `confirm()`). |
| Delete event | In-app confirmation. Then return home; songs stay in the library. |

### Out of Scope
- Redesigning the song detail or edit page beyond theme, layout and R7.
- New export formats, or changes to what the exports contain.
- Showing exports to team members.
- Dark mode.
- Backend or data-model changes.

---

## 2. Engineering Requirements

### Scope of Changes
**Confirmed in code:**
- `index.css`: the colour tokens (`--accent`, `--bg`, …) and the dark-mode block get replaced.
- `AdminLayout.tsx`: a `topbar` with NavLinks, to be replaced by the sidebar / bottom tab bar.
- `EventEditPage.tsx` handles both create (`id === 'new'`) and edit as one big form with a page-level Save. It also holds the Duplicate button, `EventExports` (with a `dirty` prop) and delete via `confirm()`. It will be rewritten as a read-only event page plus modals.
- `LineupEditor.tsx`: dropdown song picker, `prompt()`/`alert()` for new songs, up/down buttons. It will be replaced by a read-only lineup list with drag and drop, plus the add-song and edit-item modals.
- `EventsPage.tsx` already has Duplicate per row. It gains the "+ New event" modal.
- `TeamEvent.tsx`: the read-only layout to mirror. Extract its shared event view into a component used by both team and admin.
- `SettingsPage.tsx`, `SongEditPage.tsx`: native dialogs to replace (R7).
- The backend already supports everything needed: `POST /api/admin/events`, `PUT /api/admin/events/{id}`, `PUT /api/admin/events/{id}/lineup` (full replace), `POST /api/admin/songs` with title only, and `GET /api/admin/songs?q=`.

**Inferred:**
- Each lineup change (add, edit item, remove, reorder) sends the full lineup via the existing `PUT …/lineup`, built from the current server state. That is fine at this lineup size (around 5–15 items).
- `e2e/journey.py` drives the old flow (the "+ Add song to lineup" button, the "Move item 6 up" label, the Duplicate button inside the event, the page-level Save) and must be rewritten.

### Data, API, and Dependency Changes
- **No DB or API changes.**
- **New frontend dependencies (proposed, need approval):**
  - `@dnd-kit/core` + `@dnd-kit/sortable`: sortable drag and drop with touch and keyboard support, actively maintained, React 19 compatible **(verify the current version at install)**.
  - `lucide-react`: tree-shakable icon set for the sidebar and edit buttons. The alternative is hand-written inline SVGs with no dependency.

### External Services and Setup
- None.

---

## 3. Verification: Success and Proof
_Planned checks. None have been run yet._

### Successful Outcome
Starting from an empty library, the admin creates an event from a short form, lands on its page, adds a brand-new song by typing its title in the add-song modal, and reorders songs by dragging, without any browser dialog and without help.

### Verification Criteria and Methods
| Criterion | How to verify | Passing result |
|-----------|---------------|----------------|
| R3: Create shows details only and lands on the event page | e2e: click "+ New event", fill name and date, click Create | The modal has no lineup fields. The URL is `/admin/events/<id>` and the page shows the name and an empty lineup. |
| R5: Add a brand-new song by typing | e2e on an empty DB: Add song, type "Amazing Grace", choose "Add 'Amazing Grace' as new song", Add to lineup | The row appears in the lineup. `GET /api/admin/songs` has the title with empty lyrics. The lineup item is saved. |
| R5: Existing song match, no duplicate | Type an existing title in a different case | No "add as new" row is shown. Picking the match adds it, and the song count is unchanged. |
| R5: Focus and typing | Open the modal and type right away without clicking | The characters appear in the search box. |
| R4: Reorder by drag and drop | e2e: drag row 3 above row 1 and reload the page | The new order persists after reload. No ↑/↓ buttons exist. |
| R4: Section edit modals | Edit Details: change the time and Save. Edit a lineup item: change the note and Save. Reload. | Both changes persist. Cancel leaves the data unchanged. |
| R4: Duplicate only on home | Inspect the event page and the home page | No Duplicate on the event page. Duplicate on a home row still creates a copy (existing `test_duplicate.py` still passes). |
| R7: No native dialogs | `grep -rn "prompt(\|alert(\|confirm(" frontend/src`. In e2e, register a Playwright `page.on("dialog")` handler that fails the test. | No matches, and the handler never fires during the journey. |
| R1: Theme and contrast | Visual review of screenshots. Contrast check of CTA text on pastel purple. | Light pastel-purple background, pastel-purple primary buttons, contrast ≥ 4.5:1. |
| R2 / R6: Responsive layout | Screenshots at 1280px and 390px wide | Desktop: icon sidebar and exports in a right column. Mobile: bottom tab bar, and a "Print & export" button opens the panel. |
| Failure: save error keeps the modal | Stop the backend (or force a 500) and click Add to lineup | The modal stays open, inputs are kept, an inline error shows, and the lineup is unchanged. |
| Regression: exports still work | e2e: print lyrics, download chord PDF, download PPTX after building the lineup the new way | Same outputs as the current journey checks. |
| Regression: team view | Open the team link for the event | The lineup shows in the dragged order with labels and notes, in the new theme. |
| Regression: backend tests and frontend build | `pytest`, `npm run build`, `npm run lint`, `npm test` | All pass. |

### End-to-End Proof
- **Environment:** local, via `e2e/journey.py` (Playwright) against the app built as in the Docker image, plus a manual run with the real test user.
- **How it's driven:** a headless browser through the real UI only. No API shortcuts for the steps under test (song setup for export checks may still use the UI song page).
- **Starting state and inputs:** a fresh DB with no songs or events (the real DB was already cleared on 2026-11-23, with a backup in the session scratchpad), the admin password from `.env`, and a few song titles, one with lyrics and a chord PDF added later via the song page for export checks.
- **Steps:**
  1. Log in.
  2. Create an event via "+ New event".
  3. Land on the event page.
  4. Add three songs: two new by typing, then one added to the library first through the song page.
  5. Drag to reorder.
  6. Edit one item's note and the event time through the modals.
  7. Open the song page from the lineup and add lyrics and chords.
  8. Run the exports from the right panel.
  9. Duplicate the event from home.
  10. Open the team link.
- **Expected final result:** the event and lineup persist in the dragged order, new songs exist in the library, exports download, the duplicate exists, the team view matches, and no browser dialog fires.
- **Evidence to capture:** journey script output, desktop and mobile screenshots of the event page and the add-song modal, DB row counts (songs, events, lineup items) after the run, and the downloaded export files.

### Verification Constraints
- **The real-user retest** (the primary success criterion from the brainstorm) needs the user to run a session with the same tester. Until that happens, "without help" stays **unverified**; the e2e run only shows that the flow works.
- Touch drag and drop needs a real phone or tablet check by the user. Playwright touch emulation is a partial substitute.
- The pastel palette's look is a user judgement call: the user reviews the screenshots.

---

## Assumptions and Open Questions
- **Assumption:** team pages get the new theme but no sidebar, since they have one destination. If the user wants a sidebar there too, the scope is small.
- **Assumption:** "+ New event" is a modal on the home screen, not a separate page, for consistency with "all edits in modals".
- **Assumption:** each modal Save and each drag drop saves immediately, so the page has no unsaved state. This removes the `dirty` logic in exports.
- **Assumption:** label, YouTube link and note in the add-song modal are per-lineup-item fields (as today), not song fields. The "YouTube link" there is the event-specific override. If the user meant the song's default YouTube link, the new song should get it instead.
- **Assumption:** removing a song from the lineup happens inside the item's edit modal (danger action). A visible ✕ on each row is the alternative.
- **Open question (user):** approve the new dependencies `@dnd-kit/*` and `lucide-react`, or prefer hand-written SVG icons?
- **Open question (user):** the exact pastel purple. Proposed tokens: background `#f7f4fc`, primary `#b9a3e3`, primary-hover `#a58bd9`, and dark text on buttons. To confirm from screenshots.
- **Open question (user):** should the sidebar show labels under the icons, or icons only with tooltips?

## What Agents Should Ask You
- **Check with me first:** adding dependencies, deleting or changing existing data, changing what team members see beyond the theme, and changing backend APIs.
