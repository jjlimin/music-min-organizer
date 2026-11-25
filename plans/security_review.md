# Security review

Date: 2026-11-25
Scope: the backend (`backend/app/`) and Docker setup as of commit `e5a9e7c`, before any cloud deployment.

This document lists the current security issues, explains each one with an example of what can go wrong, and splits the fixes into:

- **Fix now:** changes we can make in the code today, while the app still runs on a local computer.
- **Fix at deploy time:** changes that depend on the hosting choice (AWS Lightsail, GCP, etc.), which is still being researched.

---

## Quick glossary

- **HTTP vs HTTPS:** HTTP sends data like a postcard: anyone on the network path can read it. HTTPS seals it in an envelope (encryption), so only the browser and the server can read it.
- **Reverse proxy:** a "receptionist" program (for example Caddy or nginx) that sits in front of the app. Visitors talk only to it; it handles HTTPS and forwards requests to the app inside the server.
- **Session cookie:** after the admin logs in, the browser keeps a small signed token (`mmo_admin`) that proves "this is the admin" for 30 days. Whoever holds it is the admin.
- **Team token:** the random secret in the team link (`/t/<token>`). Whoever has the link can read everything the team can read.

---

## Current issues

Severity reflects the risk **once the app is on the internet**. On a home or church Wi-Fi the risk is lower but not zero, because anyone on the same Wi-Fi can still listen in.

### 1. No HTTPS: passwords and cookies travel in plain text — High

**Where:** the app is served over plain HTTP (`uvicorn ... --port 8000`, `docker-compose.yml`).

**What can go wrong:** the admin logs in from church or café Wi-Fi. Another person on that Wi-Fi runs a free tool like Wireshark and sees:

```
POST /api/auth/login   {"password": "worship2026"}
```

They now have the admin password. The same applies to the admin session cookie and the team token.

**Fix:** at deploy time, put a reverse proxy (Caddy) in front of the app and serve only HTTPS. *Possible locally* with a self-signed certificate, but phones will show a warning, so this is mainly a deploy-time fix.

### 2. Session cookie is not marked `Secure` — High (once on the internet)

**Where:** `backend/app/auth.py:38`, `response.set_cookie(... httponly=True, samesite="lax")` with no `secure=True`.

**What can go wrong:** even after HTTPS is added, if the admin ever opens an `http://` address (an old bookmark, a typed URL), the browser sends the admin cookie unencrypted. Anyone listening can copy it and be the admin for 30 days.

**Fix now:** add a `COOKIE_SECURE` setting (default off for local http, on in production) and pass `secure=settings.cookie_secure` to `set_cookie`.

### 3. Stolen sessions can't be revoked — Medium

**Where:** `backend/app/auth.py`. Sessions are stateless signed cookies valid for 30 days. Logout only deletes the cookie from *your* browser.

**What can go wrong:** someone copies the admin cookie (see issues 1 and 2). The admin notices and changes `ADMIN_PASSWORD`. The attacker's cookie **still works**, because it is checked only against `SESSION_SECRET`, not the password.

**Fix now (pick one):**
- Simple: document that changing `SESSION_SECRET` logs everyone out, and do it whenever the password changes or a device is lost.
- Better: include a "session version" in the cookie, stored in the `setting` table. A "Log out all devices" button bumps the version, and old cookies stop working.
- Also consider a shorter session lifetime (for example 7 days instead of 30).

### 4. No limit on login attempts — High (once on the internet)

**Where:** `POST /api/auth/login` in `backend/app/auth.py:32`.

**What can go wrong:** bots constantly scan the internet for login pages. Once the app is public, one can try thousands of passwords per minute. If the password is weak (`church123`), they get in and can delete every song, event and chord sheet.

**Fix now:** add a simple in-memory limiter, for example at most 5 failed attempts per IP per 15 minutes and then a `429 Too many attempts`. A dictionary is enough for a single-process app, and it can be tested with the existing `TestClient` setup.

### 5. Weak or default admin password is accepted — High

**Where:** `backend/app/config.py:30` only checks that `ADMIN_PASSWORD` is *not empty*. `.env.example` ships `ADMIN_PASSWORD=change-me` and `SESSION_SECRET=replace-with-a-long-random-string`.

**What can go wrong:** someone copies `.env.example` to `.env` and forgets to edit it. The app starts happily with the password `change-me`, which anyone who has read the public README can try. The same goes for the example session secret: anyone who knows it can **forge** an admin cookie without ever logging in.

**Fix now:** refuse to start if:
- `ADMIN_PASSWORD` is still `change-me` or shorter than about 12 characters, or
- `SESSION_SECRET` is still the example value or shorter than 32 characters.

Show a clear error message explaining how to generate good values.

### 6. Team link gives read access to everything, forever — Medium (by design)

**Where:** `backend/app/routers/team.py`. One token, no expiry.

**What can go wrong:** a member forwards the link to a big group chat, or it ends up in a public post. Anyone can read all lineups, lyrics and chord sheets. They **cannot change anything**, because the team API is read-only.

**Fix now:** nothing urgent; the "Regenerate link" button in Settings already revokes old links. Optional improvements:
- Add `Referrer-Policy: no-referrer` (see issue 8) so the token in the URL is never sent to YouTube or other sites the team clicks through to.
- Explain on the Settings page that the link should be shared like a password.

### 7. API documentation is public — Low

**Where:** `backend/app/main.py:26`. `FastAPI(...)` serves `/docs`, `/redoc` and `/openapi.json` by default.

**What can go wrong:** no data leaks, and admin endpoints still need a login, but an attacker gets a complete map of every endpoint and parameter to probe.

**Fix now:** `FastAPI(title=..., docs_url=None, redoc_url=None, openapi_url=None)`, or turn them on only with a `DEBUG` setting.

### 8. Missing security headers — Low

**Where:** no headers are added to responses.

**What can go wrong:**
- Another website could load the app inside an invisible frame and trick the admin into clicking "Delete" (clickjacking).
- Browsers may send the full URL, including the team token, to other sites in the `Referer` header. Modern browsers usually send only the domain, but it's better to be explicit.
- Browsers may "guess" a file's type instead of trusting the declared one (content sniffing).

**Fix now:** a small middleware that adds:

```
X-Frame-Options: DENY
X-Content-Type-Options: nosniff
Referrer-Policy: no-referrer
```

`Strict-Transport-Security` (forces HTTPS) should be added only at deploy time, once HTTPS works.

### 9. No backups and no undo — High (data loss rather than attack)

**Where:** all data lives in `data/app.db` and `data/uploads/`, on one disk. Deleting a song removes it from every event lineup, permanently.

**What can go wrong:** the disk fails, an attacker gets in (issue 4), or an admin deletes the wrong song. There is nothing to restore from.

**Fix now:** add a backup script (or an admin "Download backup" button) that:
- copies the database safely with SQLite's backup API (copying the file while the app is writing can produce a broken copy), and
- zips it together with `uploads/` into a dated file like `backup-2026-11-25.zip`.

At deploy time, also turn on the host's automatic snapshots (for example Lightsail daily snapshots).

### 10. Dependencies are not checked for known vulnerabilities — Low

**Where:** `backend/requirements.txt` and `frontend/package-lock.json` are pinned (good), but nothing checks them against vulnerability databases.

**What can go wrong:** a library we use (for example Pillow or pypdf, which open uploaded files) gets a published security flaw, and we keep running the old version without knowing.

**Fix now:** run `pip-audit -r backend/requirements.txt` and `npm audit` (in `frontend/`), fix anything they report, and repeat before each deploy. Optionally add them to CI.

### 11. Concurrent admin edits overwrite each other — Medium (data integrity)

Not an attack, but listed here because it causes silent data loss once there are two admins.

**Where:** `PUT /events/{id}/lineup` replaces the whole lineup; `PUT /songs/{id}` and `PUT /events/{id}` replace the whole record. Nothing checks whether someone else saved in between.

**What can go wrong:** admin A and admin B both open next Sunday's event. A adds two songs and saves. B, still on the old page, reorders a song and saves. A's two songs disappear without any warning.

**Fix now:** optimistic locking. The client sends back the `updated_at` it loaded; if the record changed since then, the server answers `409 Conflict`, and the page shows "Someone else changed this. Reload to see their changes."

---

## Already handled well

These attacks already fail, and should stay covered by tests:

| Attack | Why it fails | Where |
|---|---|---|
| Upload `virus.exe` renamed to `chords.pdf` | File type is checked by its content (magic bytes), not its name, and the file must actually open as a PDF or image | `backend/app/files.py` |
| Upload a 2 GB file to fill the disk | Uploads stop at 20 MB | `backend/app/files.py:11` |
| Request a chord file named `../../.env` to read secrets | Files are only served from directly inside the uploads folder | `stored_file_path` in `backend/app/files.py` |
| Guess the password through response timing | Constant-time comparison (`secrets.compare_digest`) | `backend/app/auth.py:35` |
| Guess the team link | 32 random bytes (43 characters); far too many possibilities to guess | `backend/app/routers/team.py:20` |
| Change data through the team link | The team API only has read (GET) endpoints | `backend/app/routers/team.py` |
| Read the admin cookie with injected JavaScript | Cookie is `HttpOnly`; React escapes lyrics and titles when showing them | `backend/app/auth.py:38` |
| Another site makes the admin's browser send a change request | Cookie is `SameSite=Lax`, so browsers don't attach it to cross-site POST/PUT/DELETE | `backend/app/auth.py:38` |
| Secrets committed to git | `.env` and `data/` are in `.gitignore` | `.gitignore` |
| Forget to protect a new admin endpoint | The login check is attached once to the whole `/api/admin` router | `backend/app/main.py:37` |

---

## What we can fix right now (no cloud needed)

Ordered by value for effort. All of these are code changes, testable locally with `pytest`.

| # | Fix | Issue | Effort | Status |
|---|---|---|---|---|
| 1 | Refuse to start with default or weak `ADMIN_PASSWORD` / `SESSION_SECRET` | 5 | Small | Done (PR A) |
| 2 | Limit login attempts (5 failures per IP per 15 min, then 429) | 4 | Small | Done (PR A) |
| 3 | `COOKIE_SECURE` setting for the session cookie | 2 | Small | Done (PR A) |
| 4 | Turn off `/docs`, `/redoc` and `/openapi.json` (`API_DOCS=true` turns them back on) | 7 | Tiny | Done (PR A) |
| 5 | Security headers middleware (`X-Frame-Options: SAMEORIGIN`, `nosniff`, `Referrer-Policy`) | 8 | Small | Done (PR A) |
| 6 | Backup script or "Download backup" button (SQLite backup API + uploads zip) | 9 | Medium | Open |
| 7 | Run `pip-audit` and `npm audit`, update anything flagged | 10 | Small | Open |
| 8 | "Log out all devices" via a session version, and a shorter session lifetime | 3 | Medium | Open |
| 9 | Optimistic locking (`409 Conflict`) for events, lineups and songs | 11 | Medium | Open |

Suggested grouping into PRs:

- **PR A, "Security hardening":** items 1–5 (all small and in the backend).
- **PR B, "Backups":** item 6.
- **PR C, "Sessions":** item 8.
- **PR D, "Edit conflicts":** item 9 (touches backend and frontend).
- Item 7 can run any time.

## What has to wait for deployment

These depend on the hosting choice, so they stay open until that research is done:

- **HTTPS** through a reverse proxy (Caddy) with a real domain name (issue 1).
- Turning on `COOKIE_SECURE` and adding `Strict-Transport-Security` once HTTPS works (issues 2 and 8).
- Firewall: open only ports 22 (SSH, key login only), 80 and 443. Don't expose 8000 directly.
- Automatic snapshots and backups on the host (issue 9).
- Automatic operating-system security updates on the server.
- Choosing the host: Lightsail, EC2, GCP Compute Engine, etc. The app needs a **persistent disk** (SQLite file plus uploads), so serverless options such as Lambda or Cloud Run would need code changes (Postgres plus object storage).
