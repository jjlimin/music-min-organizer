# Music Ministry Organizer

- A full-stack web app for a church worship team. 
- The music director builds each event's song lineup from a shared song library. 
- Singers and musicians open one link on their phones to see the lyrics, chord sheets and a  reference for each song. 
- The app also exports PowerPoint lyric slides, a printable lyrics packet and a merged chord-sheet PDF.

It is **in production** on AWS, used by a real team since November 2026.

## Tech stack

[![Tech stack](https://skillicons.dev/icons?i=py,fastapi,sqlite,react,ts,vite,vitest,docker,aws,ubuntu,github)](https://skillicons.dev)

Also: SQLModel · TanStack Query · dnd-kit · Caddy · pytest · Playwright

---

<img width="1838" height="874" alt="Group 1" src="https://github.com/user-attachments/assets/0c2c65d3-b9cf-416d-8e60-36cfdde4828c" />

## The problem

Before this app, each week's chords, lyrics and YouTube links were scattered across group chats and sent again for every event. Slides were typed by hand, and the printouts used far more paper than needed. All of this led to some misunderstandings and overwhelming serivces. The team needed:

- **One source of truth** for songs, reused across events instead of copied.
- **Zero-friction access for volunteers.** No accounts and no app install, just a link that works on any phone due to the fact that most of them are non technical people.
- **Print and projection output in one click,** from the same data.

## Features

| The admin can... | The team can (read-only link, no login)... |
|---|---|
| **Build a song library:** save each song's lyrics, upload its chord sheet (PDF, PNG or JPG) and attach a YouTube reference | **Browse events:** see upcoming events first and past ones below, with drafts clearly marked |
| **Plan an event's lineup:** add songs, drag them into order, and label each slot (Entrance, Offertory…) with an optional note and a different YouTube version for that event | **Follow the lineup on a phone:** open each song's lyrics or chord sheet in tabs and step through with Next / Previous |
| **Add a new song on the spot** from the lineup by typing its title, then fill in lyrics and chords later | **Watch the reference video** chosen for that event, or the song's default one |
| **Duplicate last week's event** to start the next one in seconds | **Look up any song** in the library, without being able to change anything |
| **Export in one click:** PowerPoint lyric slides, a compact lyrics packet to print, and one merged PDF of all chord sheets | |
| **Share and protect access:** copy the team link, and replace it instantly if it leaks | |

---

## Architecture

```mermaid
flowchart LR
    subgraph Clients
        A[Admin browser]
        T[Team phones<br/>/t/&lt;token&gt;]
    end

    subgraph Lightsail["AWS Lightsail VM (Ubuntu, Docker Compose)"]
        C[Caddy<br/>HTTPS :443, auto Let's Encrypt]
        subgraph App["App container :8000 (not exposed)"]
            F[FastAPI]
            S[Built React SPA<br/>static files]
            X[Export engines<br/>python-pptx · pypdf · img2pdf]
        end
        D[(SQLite<br/>data/app.db)]
        U[/Uploads<br/>data/uploads/]
    end

    A -- HTTPS --> C
    T -- HTTPS --> C
    C --> F
    F --> S
    F --> X
    F --> D
    F --> U
    Snap[Daily disk snapshots] -.-> Lightsail
```

**How a request flows:** 
- Caddy terminates TLS and forwards to a single FastAPI process. 
- That process serves the compiled React app and the JSON API (`/api/...`) from the same origin. 
- Admin routes check a signed session cookie. Team routes check the token in the URL. 
- Data lives in one SQLite file plus an uploads folder on the host disk, mounted into the container, so rebuilding or replacing the container never touches it.

**Data model:**

```mermaid
flowchart LR
    E["<b>event</b><br/>name · type · date · time<br/>location · notes · playlist_url<br/>status: draft / final"]
    L["<b>lineup_item</b><br/>position · label<br/>youtube_url_override · note"]
    S["<b>song</b><br/>title · author · lyrics<br/>youtube_url · chord sheet file"]
    ST["<b>setting</b><br/>key / value<br/>(team link token)"]

    E -- "1 to many<br/>(deleted with the event)" --> L
    S -- "1 to many<br/>(reused across events)" --> L
```

`song` and `event` never contain each other: each `lineup_item` row links one song to one event, so a song is stored once and reused everywhere, and duplicating an event copies only its lineup rows. Full design with examples: [db_design.md](plans/db_design.md).

### Code layout

```
backend/app/
  main.py           app factory: routers, security headers, SPA serving
  auth.py           admin login, signed cookie, login rate limiter
  routers/          songs, events, team (read-only), exports
  exports/          slides.py (PowerPoint), chords.py (merged PDF)
  lyrics.py         lyrics → slide chunks (mirrors frontend/src/lyrics.ts)
frontend/src/
  pages/            admin screens
  pages/team/       read-only team screens
  api.ts            typed API client used through TanStack Query hooks
backend/tests/
  unit/             pure functions: no app, database or HTTP
  integration/      the app through HTTP on a real SQLite database, one file per feature
  factories.py      test data builders (songs, events, lineups) used by every test
frontend/src/
  *.test.ts         Vitest unit tests for pure logic, run in Node
  **/*.test.tsx     component tests with React Testing Library, run in jsdom
  test/             component test helpers: setup (matchers, cleanup, <dialog> stand-in),
                    a fake backend for fetch, data builders, render with React Query + router,
                    the team routes, and a way to change the page address
e2e/
  tests/            Playwright tests, one file per user flow (pytest-playwright)
  pages/            page objects: each screen's selectors and actions in one place
  support/          API setup helpers, test data, read-only database checks
shared/             test fixtures shared by the Python and TypeScript test suites
plans/              specs, database design, security review, deployment plan, runbook
```

---

## Key design decisions

### SQLite on one VM instead of Postgres or serverless
- One team, a handful of admin writes per week, a few dozen readers. SQLite handles that with no separate database server, and a backup is a disk snapshot. 
- Serverless hosting (Lambda, Cloud Run) was ruled out because its disk is wiped on every restart. That would have forced Postgres plus object storage for the chord sheets which are overkill at this point - might add it in the future.
- **Trade-off:** one instance only, no horizontal scaling. Schema changes need migrations (Alembic is planned before the first table change). If the team ever needed more, moving to Postgres would be a contained change because all data access goes through SQLModel.

### One process serves both the API and the frontend
- In production, FastAPI serves the built React app as static files. Because everything comes from one origin, no CORS configuration is needed, the session cookie works without cross-site settings, and there is a single container to deploy and monitor. 
- In development, Vite's dev server proxies `/api` to FastAPI, so hot reload still works.

### No accounts for the team: an unguessable share link
- The team members are non technical people. Accounts and passwords would mean nobody opens the app. Instead there is one read-only link containing a random 32-byte token. 
- The admin can rotate the token, which instantly kills the old link if needed.
- **Trade-off:** anyone holding the link can read the lineup. That was acceptable because the data is song lyrics and schedules, and the link can be rotated. The risk is written down in the [security review](plans/security_review.md).

### One admin password with a signed session cookie
- There is a single admin, so a full user system would have been unused complexity. 
- Login checks the password from `.env` with a constant-time comparison. On success the app sets a signed `httpOnly`, `SameSite=Lax` cookie, marked `Secure` in production (via `itsdangerous`).
- Hardening: the app refuses to start with a missing, short or example password or secret. Failed logins are rate-limited per client IP (5 attempts per 15 minutes), which is why Caddy's forwarded client address is trusted. 
- API docs are off in production, and security headers are set on every response.

### Exports: generate files on the server, print through the browser
- **Slides** (`python-pptx`): the font size is picked from the longest stanza, so every slide stays readable on the projector.
- **Chord packet** (`pypdf`, `img2pdf`, `Pillow`): merges PDFs and images in lineup order into one PDF. Images are converted to RGB first because img2pdf rejects alpha channels.
- **Lyrics packet:** a print-optimised web page (print CSS, 1–3 columns, stanzas never split) instead of a server-generated PDF. The browser's "Save as PDF" already does high-quality layout, so no PDF layout engine was needed.

### Caddy in front of the app, Lightsail over EC2
- Caddy obtains and renews Let's Encrypt certificates automatically from a few lines of config, and it is the only thing listening publicly. 
- The app's port is not exposed, and the firewall allows only 22, 80 and 443. 
- Lightsail was chosen over EC2 due to the simplicity and small scale of the app, fixed monthly price, a simple firewall and one-click snapshots, with a migration path to EC2 through snapshot export if needed in the future. 
- Deploys are automated (see [Continuous deployment](#continuous-deployment)). The server never builds: it pulls a tested image and restarts in a second or two.

---

## How it was built

The project followed a lightweight product process. Each step is documented in [`plans/`](plans/):

1. **Discovery:** [brainstorm](plans/brainstorm_music-ministry-organizer.md) with the music director about how they actually prepare an event.
2. **Specification:** [project spec](plans/project_spec.md) with scope, out-of-scope items and the technical design, plus a [database design](plans/db_design.md).
3. **v1 build,** then **user testing** with the team.
4. **Iteration 1:** testing showed that creating an event took too many and overwhelming steps. A [UX redesign spec](plans/iteration1/feature_spec_ux-redesign.md) simplified it: events start with just their details, songs can be created inline from the lineup, and editing happens in popups.
5. **Security review** before going online: [11 risks ranked by severity](plans/security_review.md), each fixed or consciously accepted.
6. **Deployment:** a [deployment plan](plans/deployment.md) explaining the hosting choices, and a copy-paste [runbook](plans/runbook.md) for setup, deploys and restoring from a snapshot.

Every change went through a branch and a pull request.

## Testing

The tests follow the test pyramid: many fast unit tests, a solid layer of integration tests, and a focused end-to-end suite.

| Layer | Tool | Where | What it covers |
|---|---|---|---|
| Unit | pytest | `backend/tests/unit/` | Lyrics chunking, slide font size, secret checks at startup, the login limiter |
| Unit | Vitest | `frontend/src/*.test.ts` | Lyrics chunking (same shared fixtures as Python), slide editing, song search ranking |
| Component | Vitest + React Testing Library | `frontend/src/**/*.test.tsx` | Every page and shared component, rendered in jsdom and used the way a person would (by role and label): the admin pages (events list, event page with exports, chord packet and keyboard reordering, song library and editor, settings, print packet), the login and admin layout, and every team page. A small fake backend (`src/test/fakeApi.ts`) answers `fetch`, and tests check the exact requests sent |
| Integration | pytest | `backend/tests/integration/` | Every API route through HTTP on a real database: auth and rate limiting, security headers, songs and uploads, events and lineups, duplication, PowerPoint and chord-PDF exports, the team link |
| End to end | Playwright | `e2e/tests/` | Real browser flows against the built app or the Docker image |

The end-to-end tests are independent: each one sets up the data it needs through the API, drives one flow through the UI with page objects, then checks the database, the uploads folder and every downloaded file. The flows are:
- logging in
- creating songs with PDF, PNG and JPG chord sheets
- building a lineup from library songs and songs created inline, then dragging to reorder
- duplicating an event and swapping a song
- deleting a song a lineup uses
- the three exports
- the team view on a phone
- the admin event page on a phone

Any native browser popup fails the test.

### Continuous integration

GitHub Actions ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs on every pull request and every push to `main`, as five parallel jobs on a clean Ubuntu runner. `main` is protected: a pull request can only merge when every job is green.

| Job | What it runs |
|---|---|
| Backend | `pytest` with coverage; fails below 95% (currently about 98%) |
| Python lint | `ruff check` on the backend and the end-to-end suite ([`ruff.toml`](ruff.toml)) |
| Frontend | `oxlint`, `vitest` with coverage (fails below 89% of lines and statements, 87% of functions, 84% of branches; currently about 92/92/90/87%), then `tsc -b && vite build` |
| End to end | builds the frontend, then runs the Playwright suite in headless Chromium; screenshots, downloads and traces of failing tests are kept as a run artifact |
| Docker | builds the production image (not pushed) |

Coverage tables appear on each run's summary page, and the full HTML reports are kept as run artifacts. Both coverage floors sit a few points under the current numbers, so a small refactor doesn't trip them but a feature merged without tests does. Raise them as coverage grows. Not covered by frontend tests on purpose, because the end-to-end suite covers them: the route table in `App.tsx`, and the modal's Tab focus trap, which needs real layout.

### Continuous deployment

[`.github/workflows/cd.yml`](.github/workflows/cd.yml) starts when CI passes on `main`:

1. **Build once.** The production image is built a single time, tagged with the commit SHA and pushed to GitHub Container Registry. The image that ships is the one CI tested, and the 1 GB server never builds anything.
2. **Approval gate.** The deploy job targets the `production` environment, which has a required reviewer. Nothing reaches the team until the deploy is approved, so it never changes during a Sunday service.
3. **Deploy over SSH.** The runner runs [`deploy.sh`](deploy.sh) on the server: pull the image, restart, wait for the container's health check. The SSH key is locked to a forced command, so it can only run `deploy <full SHA>` or `current`, never a shell. The server's host key is pinned.
4. **Smoke test.** `/api/health` returns the commit it was built from. The pipeline polls it through the public HTTPS URL until it reports the new SHA, which checks DNS, Caddy and the app together.
5. **Automatic rollback.** If the deploy or the smoke test fails, the job redeploys the previous SHA (its image is still in the registry) and stays red so the failure is seen.

Rolling back by hand is the same workflow run manually with an older commit: there is nothing to rebuild, so it takes seconds.

Run the same checks locally:

```bash
ruff check .                                   # Python lint (from the repo root)
cd backend && python -m pytest --cov           # backend tests + coverage
cd frontend && npm run coverage                # frontend tests + coverage
```

---

## Running it locally

### With Docker (one command)

Requires [Docker Desktop](https://www.docker.com/products/docker-desktop/).

```bash
git clone https://github.com/jjlimin/music-min-organizer.git
cd music-min-organizer
cp .env.example .env          # Windows PowerShell: Copy-Item .env.example .env
# edit .env: set ADMIN_PASSWORD (12+ chars) and SESSION_SECRET (32+ chars)
docker compose up --build -d
```

Open http://localhost:8000 and log in. Data is kept in `./data` on your machine. Stop the app with `docker compose down`.

To open the team link from a phone on the same Wi-Fi, add your computer's LAN address to `.env` (`LAN_ADDRESSES=192.168.x.x`). Settings will then show a phone-friendly link.

### Without Docker (development)

Requires Python 3.12 and Node.js 22. Commands below are run from the repo root; on macOS/Linux replace `.venv/Scripts/` with `.venv/bin/`.

**Setup (once):**

```bash
git clone https://github.com/jjlimin/music-min-organizer.git
cd music-min-organizer

python -m venv backend/.venv
backend/.venv/Scripts/pip install -r backend/requirements-dev.txt
(cd frontend && npm ci)

cp .env.example .env          # Windows PowerShell: Copy-Item .env.example .env
# edit .env: set ADMIN_PASSWORD (12+ chars) and SESSION_SECRET (32+ chars)
# generate a secret with: python -c "import secrets; print(secrets.token_urlsafe(32))"
```

**Run with live reload** (two terminals):

```bash
# terminal 1: API on :8000
(cd backend && .venv/Scripts/python -m uvicorn app.main:create_app --factory --port 8000)

# terminal 2: React dev server on :5173, forwards /api to :8000
(cd frontend && npm run dev)
```

Open http://localhost:5173. Restart the API after changing backend code.

**Or run it as one process,** the same way production does (FastAPI serves the built frontend):

```bash
(cd frontend && npm run build)
(cd backend && .venv/Scripts/python -m uvicorn app.main:create_app --factory --host 0.0.0.0 --port 8000)
```

Open http://localhost:8000. `--host 0.0.0.0` lets phones on the same Wi-Fi reach it; leave it out to keep the app on this computer only.

### Running the tests

Tests run on your machine, not in Docker: the image only contains what the app needs to run. Do the **Without Docker** setup above first (even if you run the app with Docker), then:

```bash
(cd backend && .venv/Scripts/python -m pytest -q)            # backend: all
(cd backend && .venv/Scripts/python -m pytest -q -m unit)    # backend: only the fast unit tests
(cd frontend && npm test)                                     # frontend

# end to end (uses a throwaway data folder)
backend/.venv/Scripts/python -m playwright install chromium   # once
(cd frontend && npm run build)
backend/.venv/Scripts/python -m pytest e2e                     # add --headed to watch it
```

The end-to-end suite starts its own server on a temporary data folder, so your real `data/` is never touched. Screenshots and downloads go to `test-results/`; add `--tracing retain-on-failure` to keep a Playwright trace of any failing test. To run it against the Docker image instead, start a container with the test password, then point the suite at it (the tests only check the data they create, so the folder doesn't have to be empty):

```bash
mkdir /tmp/mmo-e2e-data
docker build -t music-min-organizer .
docker run -d --name mmo-e2e -p 8765:8000 \
  -e ADMIN_PASSWORD=e2e-password -e SESSION_SECRET=e2e-session-secret-0123456789abcdef \
  -v /tmp/mmo-e2e-data:/app/data music-min-organizer
backend/.venv/Scripts/python -m pytest e2e --base-url http://127.0.0.1:8765 --data-dir /tmp/mmo-e2e-data
docker rm -f mmo-e2e
```

### Your data

Everything lives in `data/` (git-ignored): `app.db` for songs, events and lineups, and `uploads/` for chord sheets. To back up, stop the app and copy the folder. In production, daily disk snapshots cover it (see the [runbook](plans/runbook.md)).

---

## Roadmap

- Alembic database migrations (needed before the first schema change)
- Optimistic concurrency so two admins editing at once can't overwrite each other
