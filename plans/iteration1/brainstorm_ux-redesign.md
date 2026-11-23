# Brainstorm: Iteration 1 — Simpler Event & Song Flow

**Date:** 2026-11-23

---

## Core

### What are you building?
A UX redesign of the music ministry organizer based on testing with a real user. Event creation and song adding felt overwhelming, mostly because new songs start empty. This iteration splits event creation from building the lineup, replaces browser alerts with in-app modals, and gives the app a calmer, lighter look.

**Project type:** internal tool (iteration on working v1)

### MVP Features

**Look & navigation**
- Light theme with a very light pastel-purple background; main CTA buttons are pastel purple.
- Icon sidebar replaces the top navbar on desktop.
- On mobile, a bottom tab bar replaces the sidebar.

**Event creation**
- The create-event form asks only for event details (no lineup or songs).
- On save, go straight to the new event's page, where songs are added.

**Event page (admin)**
- The admin sees the event page the same way a member does, plus an **Edit** button at the top right of each editable section.
- Edit opens a **modal** with clear Save and Cancel buttons. No inline edit mode without a save button.
- Songs are reordered with **drag and drop** (no up/down buttons).
- The Duplicate button lives **only on the home screen**, not inside the event.
- Print & exports sit in a **floating section on the right** on desktop and collapse into a single button on mobile.

**Add-song modal**
- "Add song" on the event page opens a modal (no Chrome `prompt`/`alert`).
- The cursor is in the search box right away, so the user can type immediately.
- Matching songs from the DB show as the user types. The last row always reads **"Add '<typed title>' as new song"**, so an almost-empty song list never blocks the user.
- When creating a new song, **title is the main field**. Label, YouTube link and note are visually secondary (smaller or folded under the title).
- Lyrics and the chord PDF are not asked for here; the admin adds them later from the song's page.

**General**
- No native browser dialogs anywhere; all confirmations and inputs use the app's own UI.

### Verification: Success and Proof
- **Success looks like:** the same test user creates an event and adds a brand-new song (not in the DB) **without help**.
- **How to verify:** re-run the user test on a clean DB (songs and events cleared 2026-11-23). Also update `e2e/journey.py` to the new flow.

---

## Optional Questions

### Out of Scope
- A full redesign of the song detail page beyond theme and layout changes.
- New export formats.

### Design & Style
- Very light pastel-purple background, pastel-purple CTAs, light mode only.
- Icon sidebar (desktop), bottom tab bar (mobile).
- Modals for every edit and add action.

### Tech Stack
- Existing: React + Vite + TypeScript frontend, FastAPI + SQLite backend, Docker.
- Drag-and-drop library: undecided (recommend one when speccing).

### Existing Context
- `plans/brainstorm_music-ministry-organizer.md`, `plans/project_spec.md`: original v1 plan.
- `frontend/src/pages/EventEditPage.tsx`, `frontend/src/components/LineupEditor.tsx`: current all-in-one event creation and editing.
- `frontend/src/components/DuplicateDialog.tsx`, `EventExports.tsx`: these move to the home screen and the floating panel.
- `frontend/src/components/AdminLayout.tsx`, `frontend/src/pages/team/TeamLayout.tsx`, `TeamEvent.tsx`: the navbar to replace, and the member event view the admin view should mirror.
- DB backup made before clearing: scratchpad `backup-2026-11-23/` (temporary location).

### What Agents Should Ask You
- **Check with me first:** deleting data, adding new dependencies, changing the member-facing view.

### Open Questions and Next Step
- **Open questions:**
  - Does the member/team side also get the sidebar and the new theme, or only admin? (Assumed: both, for consistency.)
  - Which event sections are editable (details, lineup, slides, notes...), and is each its own modal?
  - Does the floating exports panel also show for members?
  - Which icons go in the sidebar?
  - Which drag-and-drop library to use, and does drag and drop also work on touch?
- **Next step:** write a spec (`create-spec`) from this brainstorm, then build per the git workflow (one branch and PR per issue).
