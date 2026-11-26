# Music Ministry Organizer

A local web app for a worship team or music ministry. The admin builds the lineup for each event (mass, conference, worship night) from a reusable song library. The team then opens one share link on their phones to see lyrics, chord sheets and YouTube references.

- **Song library:** typed lyrics, one chord sheet (PDF, PNG or JPG), and a default YouTube link per song. Deleting a song also removes it from every event lineup it was in.
- **Events:** create one with just its details, then add songs on its page. Search the library or type a new title to add it on the spot; lyrics and chords can come later. Drag songs to reorder them. Each lineup item can have a label (Entrance, Offertory, Morning Worship…), a per-event YouTube version and a note. Events also have a playlist link, notes, and Draft/Final status.
- **Duplicate:** copy last week's event to start the next one (from the Events list).
- **Team link:** one read-only link with no accounts. Laid out for phones, with Lyrics/Chords tabs and Next/Previous buttons. Members get the same sidebar as the admin (Events, Songs, Settings) without anything that changes data.
- **Exports:** PowerPoint lyric slides, a condensed lyrics packet to print (as few pages as possible), and one merged PDF of all chord sheets.

Planning docs: [brainstorm](plans/brainstorm_music-ministry-organizer.md) · [spec](plans/project_spec.md) · [database design](plans/db_design.md) · iteration 1 (after user testing): [brainstorm](plans/iteration1/brainstorm_ux-redesign.md) · [spec](plans/iteration1/feature_spec_ux-redesign.md)

## Quick start with Docker (one command)

You only need [Docker Desktop](https://www.docker.com/products/docker-desktop/), running. You don't need Python or Node.

```bash
git clone https://github.com/jjlimin/music-min-organizer.git
cd music-min-organizer
cp .env.example .env          # Windows PowerShell: Copy-Item .env.example .env
# edit .env: set ADMIN_PASSWORD and SESSION_SECRET

docker compose up --build -d
```

Open http://localhost:8000 and log in.

| Task | Command |
|---|---|
| Start, or rebuild after pulling new code | `docker compose up --build -d` |
| Stop | `docker compose down` |
| See logs | `docker compose logs -f` |
| Check it's healthy | `docker compose ps` |

- **Your data stays on your computer** in `./data`, which is mounted into the container. Stopping, rebuilding or deleting the container doesn't touch it.
- **Phones:** inside Docker, the app can't detect your computer's Wi-Fi address. Find it with `ipconfig` (the IPv4 Address) and add `LAN_ADDRESSES=192.168.x.x` to `.env`, then run `docker compose up -d`. Settings will then show the phone link. Docker Desktop already accepts connections from your network on the port.
- **Different port:** if port 8000 is taken, set `PORT=8080` in `.env`.
- The container restarts on its own after a reboot, as long as Docker Desktop is running.

The rest of this README covers running without Docker, for development.

## Requirements (without Docker)

- Python 3.12
- Node.js 22 (with npm)

## Setup (once)

```bash
git clone https://github.com/jjlimin/music-min-organizer.git
cd music-min-organizer

# Backend
python -m venv backend/.venv
backend/.venv/Scripts/pip install -r backend/requirements-dev.txt     # Windows
# backend/.venv/bin/pip install -r backend/requirements-dev.txt       # macOS / Linux

# Frontend
cd frontend
npm ci
npm run build
cd ..

# Settings: copy the example and set your own password
cp .env.example .env        # Windows PowerShell: Copy-Item .env.example .env
```

Edit `.env`:

- `ADMIN_PASSWORD`: the password for the admin login page. At least 12 characters.
- `SESSION_SECRET`: a random string of at least 32 characters. Generate one with `python -c "import secrets; print(secrets.token_urlsafe(32))"`. Changing it logs everyone out.

The app refuses to start if either one is missing, too short, or still the example value. After 5 wrong passwords within 15 minutes, logins from that address are blocked for up to 15 minutes.

Optional: `COOKIE_SECURE=true` once the app is served over HTTPS, and `API_DOCS=true` to see the interactive API docs at `/docs` while developing.

## Run it

Use one command after `npm run build`. FastAPI serves both the app and the API:

```bash
cd backend
.venv/Scripts/python -m uvicorn app.main:create_app --factory --host 0.0.0.0 --port 8000
```

Open http://localhost:8000 and log in with your `ADMIN_PASSWORD`.

`--host 0.0.0.0` lets phones on the same Wi-Fi reach the app. The first time, Windows may ask whether to allow Python through the firewall; allow it on **private** networks. Leave `--host 0.0.0.0` out if only this computer should use the app.

### Development mode (live reload of the frontend)

Run these in two terminals:

```bash
# 1) API on :8000
cd backend
.venv/Scripts/python -m uvicorn app.main:create_app --factory --port 8000

# 2) React dev server on :5173 (forwards /api to :8000)
cd frontend
npm run dev
```

Open http://localhost:5173. After changing backend code, restart the API.

## Sharing with the team

1. Go to **Settings** and copy the **team link**.
2. Phones can't open `localhost`. While you run the app on your computer, Settings also lists your computer's Wi-Fi addresses (for example `http://192.168.1.20:8000/t/…`). Send that address to the group chat. Phones must be on the same Wi-Fi.
3. **Make a new link…** replaces the link. Use it if the link leaks. The old link stops working right away.

Reaching phones outside your Wi-Fi needs hosting, which this prototype doesn't include yet.

## Printing

On an event page, in the **Print & export** panel on the right (on a phone or narrow window, tap the **Print & export** button at the top):

- **Download PowerPoint:** a title slide per song, then one slide per stanza. A blank line in the lyrics starts a new slide. In the song editor you can also split or join slides from the preview.
- **Print lyrics:** a condensed packet for singers. Choose 1–3 columns and the font size, then print or "Save as PDF".
- **Download chord packet:** all chord sheets in lineup order, in one PDF. If some songs have no chord sheet, the app lists them first.

## Your data

Everything lives in `data/`, which git ignores:

- `data/app.db`: songs, events and lineups (SQLite)
- `data/uploads/`: uploaded chord sheets

To back up, stop the app and copy the whole `data/` folder. To restore, put the folder back.

## Tests

```bash
# Backend unit/API tests
cd backend && .venv/Scripts/python -m pytest -q

# Frontend unit tests
cd frontend && npm test

# End-to-end journey through the real UI (uses a throwaway data folder)
backend/.venv/Scripts/python -m playwright install chromium   # once
cd frontend && npm run build && cd ..
backend/.venv/Scripts/python e2e/journey.py
```

The journey script follows the main flow:

1. Create 9 songs with chord sheets on the song page.
2. Create a mass from the **+ New event** popup. Add 10 songs with the **Add song** popup: 8 from the library and 2 typed in as new songs. Drag one song up. Then open the two new songs from the lineup and add their lyrics and chord sheets.
3. Duplicate the mass from the Events list and swap a song in its edit popup.
4. Walk the lineup on a phone-size screen through the team link.
5. Download the slides and the chord packet, and print the lyrics packet.
6. Save desktop and phone screenshots of the event page and the add-song popup.

Any browser popup (alert, confirm or prompt) fails the run, since the app should only use its own. It then checks the database, the uploads folder and every downloaded file.

To run the same journey against the Docker image, start a container on an empty, throwaway data folder with the test password. Then point the script at it:

```bash
mkdir /tmp/mmo-e2e-data
docker run -d --name mmo-e2e -p 8765:8000 -e ADMIN_PASSWORD=e2e-password -e SESSION_SECRET=e2e-session-secret-0123456789abcdef \
  -v /tmp/mmo-e2e-data:/app/data music-min-organizer
backend/.venv/Scripts/python e2e/journey.py --url http://127.0.0.1:8765 --data-dir /tmp/mmo-e2e-data
docker rm -f mmo-e2e
```

## Project layout

```
Dockerfile, docker-compose.yml   one-command run (see Quick start)
docker-compose.prod.yml, Caddyfile, deploy.sh   production server with HTTPS (see plans/runbook.md)
backend/   FastAPI + SQLModel (SQLite); app/routers/*, app/exports/{slides,chords}.py, tests/
frontend/  React + TypeScript (Vite); src/pages/* (admin), src/pages/team/* (team view)
shared/    test fixtures used by both backend and frontend (lyrics → slides rule)
e2e/       end-to-end journey script (Playwright)
plans/     brainstorm, spec, database design, deployment plan and server runbook
```
