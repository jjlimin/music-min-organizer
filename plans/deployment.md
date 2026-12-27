# Deployment plan: AWS Lightsail

Date: 2026-11-25 (updated 2026-11-26)
Status: **live since 2026-11-26** on Lightsail (eu-north-1, Stockholm) with a DuckDNS subdomain. All launch checks passed. Open: Builder ID MFA, spend limit after upgrading, Alembic migrations.

> **Change 2026-11-26: AWS account setup rewritten for the new AWS account type.**
> The AWS account was created with AWS's new default sign-up ("Sign up for AWS (new)", introduced September 2026). This account type works differently from the classic account this plan was written for:
> - It has **no root user**. The **AWS Builder ID** owns the account, so the old step "turn on MFA for the root user" doesn't apply. MFA goes on the Builder ID instead.
> - **IAM users can't sign in to the console** in this account type (they are for programmatic access only), so the planned separate IAM admin user is dropped. The Builder ID with MFA replaces root plus an IAM admin user.
> - **Budgets work differently:** on the free plan nothing is charged until the account is upgraded to a paid plan. After the upgrade, a per-project **spend limit** replaces the budget alert.
> - **The Region is fixed** by AWS based on the contact address country and can't be changed.
> - **Lightsail is supported** on the free plan, so the rest of the plan (Lightsail, Caddy, domain, server setup) is unchanged.
>
> Affected sections: 2 (AWS account setup), 4.1 (Region), 6 (cost) and the order of work.
>
> **Also changed 2026-11-26: DNS now comes before the app starts.** Previously the app (and Caddy) started in step 4.5 and DNS was pointed in step 4.6, so Caddy's first certificate request would fail and could hit Let's Encrypt rate limits. DNS is now step 4.3, right after the static IP is attached. Section 3 now explains that registering the domain needs no IP, and that the home IP DuckDNS fills in should be replaced with a `127.0.0.1` placeholder right away (DNS records are public and kept in history).
> Sources: [Compare sign-up options](https://docs.aws.amazon.com/accounts/latest/reference/sign-up-for-aws.html), [Supported services (new sign-up)](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html), [Spend limits](https://docs.aws.amazon.com/accounts/latest/reference/create-spend-limit.html), [Register MFA devices](https://docs.aws.amazon.com/accounts/latest/reference/register-mfa-devices.html), [Project Regions](https://docs.aws.amazon.com/accounts/latest/reference/project-regions.html).

Goal: run the app on the internet so the team can open lineups, lyrics and chord sheets from anywhere (home, mobile data), not only on the admin's Wi-Fi. First use is a one-month test with the team.

Related: [security review](security_review.md).

---

## Architecture

```
Team phones / admin laptop
        │  https://music.yourdomain.com
        ▼
┌─────────── AWS Lightsail instance (Ubuntu) ──────────┐
│  Caddy (ports 80/443)  ── handles HTTPS ──┐          │
│                                           ▼          │
│                          App container (port 8000,   │
│                          not reachable from outside) │
│                                   │                  │
│                          ./data  (database + PDFs)   │
└──────────────────────────────────────────────────────┘
   + daily Lightsail snapshots (backup of the whole disk)
```

- **Same Docker setup as today**, with Caddy added in front and the server in AWS instead of a laptop.
- **Caddy** is a reverse proxy: visitors only talk to it. It handles HTTPS and gets and renews free Let's Encrypt certificates automatically, then forwards requests to the app.
- **Data** (SQLite database and uploaded chord sheets) stays in `./data` on the server's disk, outside the container, so rebuilding the app never touches it.

### Why Lightsail

- The app needs a **persistent disk** (SQLite file plus uploads). Serverless options (Lambda, Cloud Run, Lightsail container service) wipe their disk, so they would need Postgres and object storage, which means code changes and extra cost.
- Lightsail is a virtual server with **one fixed monthly price** (computer, disk, data transfer, public IP), a simple firewall, and one-click snapshots. EC2 does the same with more setup (VPC, security groups, separate billing per piece), which this app doesn't need.
- Moving to EC2 later is possible by exporting a Lightsail snapshot.

---

## 1. Code changes (one PR, done by Claude)

| Change | Why |
|---|---|
| `docker-compose.prod.yml`: adds a Caddy service; the app no longer publishes port 8000 | HTTPS, and no way to reach the app without going through Caddy |
| `Caddyfile`: the domain, a reverse proxy to the app, and a `Strict-Transport-Security` (HSTS) header | HTTPS config; HSTS makes browsers always use HTTPS for the site |
| Trust Caddy's forwarded client address (uvicorn `FORWARDED_ALLOW_IPS` in the production compose file) | Without it every visitor appears to come from Caddy, so the login limit would block everyone after one person's wrong guesses |
| Production `.env` values: `COOKIE_SECURE=true`, `DOMAIN=...` | Login cookie only travels over HTTPS; Caddy knows which domain to get a certificate for |
| `deploy.sh`: pull the commit's image from GHCR, restart, wait for the health check | Run by the CD pipeline, or by hand (see section 5) |
| [Runbook](runbook.md) with every server command | Nothing to remember by heart |

### Later PR: database migrations (Alembic)

Needed **before the first feature that changes a database table**.

The app creates tables with `SQLModel.metadata.create_all`, which only creates *missing tables*. It never adds a *new column* to an existing table.

Example: a "key" (C, G, D…) field is added to songs. Locally the test database can simply be deleted. On the server it holds real data, so the new code would fail with `no such column`. Migrations are small versioned scripts that upgrade the live database safely, and `deploy.sh` will run them.

---

## 2. AWS account setup (admin, about 20 minutes)

The account uses AWS's new account type: the **AWS Builder ID** is the owner login (no root user), and resources live in a **project** (each project is its own AWS account with its own spend limit).

1. **Account: done (2026-11-25).** Free plan active: USD $100 credits (up to $100 more from activities). It **expires on 25 May 2027** or when the credits run out, whichever comes first. Upgrade to a paid plan before then if the team relies on the app.
2. **Turn on MFA for the Builder ID** right away. It now protects the whole account.
   - `https://settings.aws.com` → **Manage security and sign-in** → **Security** → **Register device**.
   - Register **two** devices (for example an authenticator app and a passkey or security key). If all MFA devices are lost, the account can't be recovered, because there is no root user to fall back on.
   - If the Builder ID signs in with Google, GitHub or Apple, turn on MFA on that account too.
3. **Check the project's Region:** Project → Overview → Additional Info. AWS picks it from the contact address country (`us-east-2` Ohio, `eu-north-1` Stockholm or `ap-southeast-2` Sydney) and it can't be changed. The Lightsail instance goes in that Region.
4. **Budget protection:**
   - **Free plan (now):** AWS charges nothing until the account is upgraded, so there is no surprise-bill risk.
   - **After upgrading to a paid plan:** set a **spend limit** right away: AWS Settings → Billing → Cost by project → Spend limit → Set limit. The minimum is $20. Alerts go out at 50%, 75% and 90%.
   - **Warning:** when the limit is reached, AWS **pauses the project and stops all resources**, which takes the team's app offline (data is deleted if the project isn't reactivated within 90 days). Set the limit well above the expected Lightsail cost and act on the 75% alert.
5. **No IAM user needed.** In this account type IAM users can't use the console. Only the admin manages AWS, through the Builder ID. If a second admin is needed later, invite them by email in AWS Settings ("Invite team members").

---

## 3. Domain name (admin, about 15 minutes)

HTTPS certificates are issued to a **domain name**, not a bare IP address. Options:

| Option | Cost | Notes |
|---|---|---|
| Buy a domain (Route 53, Namecheap, Cloudflare…) | About $10–15/year | Professional, fully yours. For example `music.ourministry.org` |
| Free subdomain (for example DuckDNS: `ourteam.duckdns.org`) | $0 | Fine for the test month; depends on a free service and looks less official |

Switching domains later only changes the team link.

This step only **reserves the name**; no server IP is needed yet. The name is needed for the production `.env` (`DOMAIN=...`) during server setup. Pointing it at the server happens in section 4, step 3, once the static IP exists. 

**DuckDNS: replace the home IP right away.** When a subdomain is created, DuckDNS fills in the home router's **public IP** automatically. DNS records are public and stay in passive-DNS history sites even after they change, so the name would stay linked to the home connection. That is risky if the router forwards any ports, has UPnP on, or is out of date.

1. Create the subdomain on DuckDNS.
2. **Immediately** change its **current ip** to `127.0.0.1` and click **update ip**. That placeholder points nowhere useful and keeps the home IP out of DNS.
3. In section 4, step 3, replace `127.0.0.1` with the Lightsail static IP.

Also check the home router: no port forwarding that isn't needed, and UPnP off if nothing uses it.

---

## 4. Server setup (admin and Claude together)

Exact copy-paste commands are in the [runbook](runbook.md).

1. **Create the Lightsail instance**
   - Platform: Linux/Unix, blueprint: OS only, **Ubuntu 24.04 LTS**
   - Region: the project's fixed Region (see section 2, step 3). It can't be chosen in this account type.
   - Plan: **1 GB RAM** or more (512 MB is too small to build the app). Check the current price on the Lightsail pricing page.
2. **Attach a static IP** (free while attached). Without it the public address changes when the instance restarts.
3. **DNS: point the domain at the static IP** (before the app starts, see the note below).
   - DuckDNS: on the DuckDNS page, replace the `127.0.0.1` placeholder (section 3) with the static IP in the subdomain's **current ip** field and click **update ip**.
   - Bought domain: at the domain provider, add an **A record** pointing the domain (for example `music.yourdomain.com`) to the static IP.
   - Check: after a minute or two, `nslookup yourteam.duckdns.org` (or the bought domain) should return the static IP. Don't continue until it does.
   - **Why before the app starts:** Caddy requests the HTTPS certificate as soon as it starts. If the domain still points somewhere else (for example the `127.0.0.1` placeholder), the request fails. Caddy retries, but repeated failures can hit Let's Encrypt rate limits and delay HTTPS.
4. **Networking tab (firewall):** allow only **22** (SSH), **80** (HTTP, needed for certificates and redirects) and **443** (HTTPS). Do not open 8000.
5. **Turn on automatic daily snapshots.**
6. **Connect** with the browser-based SSH button and run the setup:
   - add a swap file (safety net so the build doesn't run out of memory)
   - install Docker and the Docker Compose plugin
   - confirm automatic security updates (`unattended-upgrades`) are on
   - give the server read-only access to the **private** GitHub repo with a **deploy key** (a key that can only read this one repo, not the whole GitHub account)
   - `git clone` the repo
   - create the production `.env`: a strong `ADMIN_PASSWORD` (12+ characters), a new random `SESSION_SECRET`, `COOKIE_SECURE=true`, `DOMAIN=...`
   - start it: `docker compose -f docker-compose.prod.yml up --build -d`. Caddy gets the certificate automatically, usually within a minute, because DNS already points here (step 3).
7. **Check:**
   - the browser shows the padlock at `https://...`, and `http://...` redirects to it
   - admin login works
   - upload a chord PDF, then view it on a phone **on mobile data, not Wi-Fi**
   - the exports (slides, chord packet, print) download
8. **Team link:** Settings → regenerate the link, then send the new `https://` link to the team.

**Existing data:** the local database only has test data (1 song, 1 event), so the server starts empty. To move local data instead, copy the `data/` folder to the server before the first start.

---

## 5. Updating the app

Updated 2026-12-27: deploys are automated by a CD pipeline (`.github/workflows/cd.yml`). The commands are in the runbook (Part B; setup in Part C).

```
1. Build the feature locally        (branch → PR → CI green → merge to main)
2. CI runs again on main            (all jobs green)
3. CD builds the image once         (tagged with the commit SHA, pushed to GHCR)
4. Approve the deploy               (Actions → the CD run → Review deployments)
5. CD deploys and checks            (deploy.sh over SSH, then /api/health must report the new SHA)
```

- **Why an approval gate instead of deploying every merge:** the team uses the app live during services. Approval keeps control over *when* it changes (not on Sunday morning) while removing the manual steps.
- **Why build in CI, not on the server:** the image that runs is the one CI tested, the 1 GB server stays free for the app, and every commit's image stays in the registry, so a rollback is a pull, not a rebuild.
- **Downtime:** a second or two while the container restarts.
- **Data is safe:** `./data` lives outside the container, so deploys don't touch it.
- **Database changes:** once Alembic is added, `deploy.sh` runs migrations. **Take a manual snapshot before approving a deploy with a database change.**
- **If an update breaks something:**
  - the deploy fails its health check: CD rolls back to the previous commit on its own and the run turns red
  - found later: run the CD workflow by hand with the last good commit (seconds, nothing is rebuilt)
  - data problem: restore last night's snapshot (changes since then are lost)

---

## 6. Running it

- **Backups:** automatic daily snapshots. Manual snapshot before risky updates. Once a month, check that a snapshot actually restores (create a new instance from it, then delete it).
- **Security updates:** Ubuntu installs them automatically (`unattended-upgrades`).
- **Crashes:** Docker restarts the app on its own (`restart: unless-stopped`). Optional: a free uptime monitor (for example UptimeRobot) that emails when the site is down.
- **Cost:** Lightsail plan (monthly) plus domain (yearly). Free plan credits cover Lightsail until 25 May 2027 or until they run out. After upgrading to a paid plan, the project spend limit watches it (see section 2, step 4).
- **Security backlog** (from the [security review](security_review.md)): "log out all devices", warnings when two admins edit the same thing, dependency audit (`pip-audit`, `npm audit`), backup download.

---

## Order of work

| # | Who | What | Status |
|---|---|---|---|
| 1 | Claude | PR: production compose, Caddy, forwarded client address, `deploy.sh`, runbook | Done (#44, #45) |
| 2 | Admin | AWS account (done), Region checked: eu-north-1 (done), Builder ID MFA (two devices; **not done yet**), spend limit after upgrading to a paid plan (before 25 May 2027) | Mostly done |
| 3 | Admin | Choose and set up a domain (DuckDNS subdomain) | Done |
| 4 | Both | Create the instance, static IP, point DNS at it, firewall, snapshots, server setup | Done |
| 5 | Both | HTTPS check, regenerate team link, send it to the team | Done (2026-11-26) |
| 6 | Claude | PR: Alembic migrations (before the first table-changing feature) | Open |

Steps 1, 2 and 3 can happen at the same time.
