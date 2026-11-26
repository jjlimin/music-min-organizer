# Server runbook

Copy-paste commands for setting up and running the app on the AWS Lightsail server. The *why* behind each step is in the [deployment plan](deployment.md); this file is the *how*.

Placeholders look like `<your-domain>`: replace them, including the `<` `>`. Never paste real passwords or secrets into this file.

---

## Part A: First-time setup

### 1. Create the instance (Lightsail console)

- **Create instance** → Linux/Unix → OS Only → **Ubuntu 24.04 LTS**.
- Region: the project's fixed Region (deployment plan, section 2, step 3).
- Plan: **1 GB RAM** or more.
- Name: for example `music-min-organizer`.

### 2. Attach a static IP (Lightsail console)

Networking → **Create static IP** → attach it to the instance. Write the address down; below it's `<static-ip>`.

### 3. Point the domain at the static IP

Do this **before** the first start (step 8), so Caddy's first certificate request works.

- **DuckDNS:** on duckdns.org, replace the `127.0.0.1` placeholder in your subdomain's **current ip** with `<static-ip>` and click **update ip**.
- **Bought domain:** at the domain provider, add an **A record**: name `music` (or `@`), value `<static-ip>`.

Check from your own computer (PowerShell or a terminal). Wait until it prints `<static-ip>`; that can take a few minutes:

```
nslookup <your-domain>
```

### 4. Firewall and snapshots (Lightsail console)

- Instance → **Networking** → IPv4 firewall: keep **SSH (22)** and **HTTP (80)**, add **HTTPS (443)**. Nothing else. Never open 8000. Do the same under IPv6 if it's listed.
- Instance → **Snapshots** → turn on **Automatic snapshots**.

### 5. Prepare the server

Instance → **Connect using SSH** (opens a terminal in the browser). Run each block, one at a time.

**Swap file** (2 GB of disk used as extra memory, so building the app doesn't run out of memory):

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
free -h   # the "Swap" row should show 2.0Gi
```

**Docker and the Compose plugin** (Docker's official Ubuntu packages):

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker $USER
```

Then **close the SSH window and connect again** (the group change only applies to new logins), and check:

```bash
docker compose version   # prints a version, no "permission denied"
```

**Automatic security updates** (usually already on in Ubuntu):

```bash
cat /etc/apt/apt.conf.d/20auto-upgrades
```

Both lines should end in `"1";`. If the file is missing or shows `"0";`:

```bash
sudo apt-get install -y unattended-upgrades
sudo dpkg-reconfigure -plow unattended-upgrades   # choose "Yes"
```

### 6. Get the code (read-only deploy key)

The repo is private. A **deploy key** lets this server read this one repo and nothing else on your GitHub account.

On the server:

```bash
ssh-keygen -t ed25519 -f ~/.ssh/github_deploy -N "" -C "lightsail music-min-organizer"
cat ~/.ssh/github_deploy.pub
```

On GitHub: repo → **Settings** → **Deploy keys** → **Add deploy key**. Title `lightsail`, paste the line printed above, leave **Allow write access unticked**, then **Add key**.

Back on the server:

```bash
cat >> ~/.ssh/config <<'EOF'
Host github.com
  IdentityFile ~/.ssh/github_deploy
  IdentitiesOnly yes
EOF
chmod 600 ~/.ssh/config
ssh -T git@github.com   # type "yes" once; expect "successfully authenticated ... does not provide shell access"
git clone git@github.com:jjlimin/music-min-organizer.git ~/music-min-organizer
cd ~/music-min-organizer
```

### 7. Create the production `.env`

Generate a session secret and copy the printed line:

```bash
python3 -c "import secrets; print(secrets.token_urlsafe(32))"
```

Create the file:

```bash
cp .env.example .env
nano .env
```

Set these values (and leave the rest commented out):

```
ADMIN_PASSWORD=<a strong password, at least 12 characters>
SESSION_SECRET=<the secret printed above>
DOMAIN=<your-domain>
```

Save with **Ctrl+O**, **Enter**, then exit with **Ctrl+X**. Then keep the file private:

```bash
chmod 600 .env
```

`COOKIE_SECURE` doesn't need to be set: the production compose file always turns it on.

### 8. First start

Only after step 3's `nslookup` shows `<static-ip>`:

```bash
docker compose -f docker-compose.prod.yml up --build -d
```

The first build takes a few minutes. Then watch Caddy get the certificate (look for `certificate obtained successfully`, then press **Ctrl+C** to stop watching; the app keeps running):

```bash
docker compose -f docker-compose.prod.yml logs -f caddy
```

### 9. Check

- `https://<your-domain>` shows the padlock; `http://<your-domain>` redirects to it.
- Admin login works.
- Upload a chord PDF, then open it on a phone **on mobile data, not Wi-Fi**.
- The exports (slides, chord packet, print) download.
- Settings → **regenerate the team link**, then send the new `https://` link to the team.

---

## Part B: Everyday commands

Connect with **Connect using SSH**, then:

```bash
cd ~/music-min-organizer
```

| Task | Command |
|---|---|
| Deploy the latest `main` | `./deploy.sh` |
| Is it running? | `docker compose -f docker-compose.prod.yml ps` |
| App logs (Ctrl+C to stop watching) | `docker compose -f docker-compose.prod.yml logs -f app` |
| Caddy logs (HTTPS, certificates) | `docker compose -f docker-compose.prod.yml logs -f caddy` |
| Restart without updating | `docker compose -f docker-compose.prod.yml restart` |
| Disk space left | `df -h /` |

### Update the app

1. Build the feature locally and merge it to `main` (branch → PR → tests → merge).
2. Deploy when nobody is in the middle of a service:

```bash
./deploy.sh
```

It pulls `main`, rebuilds, restarts (a few seconds of downtime) and removes old images. If the build fails, it stops and the running app stays as it was.

### Before a risky update: manual snapshot

Lightsail console → instance → **Snapshots** → **Create snapshot**. Always do this before deploying a database change.

### Roll back

**Code problem** (about 2 minutes). Find the last good commit and deploy it:

```bash
git log --oneline -10
./deploy.sh <commit>
```

When the fix is merged to `main`, `./deploy.sh` (no commit) goes back to the latest.

**Data problem:** Lightsail console → **Snapshots** → pick last night's snapshot → **Create new instance**. When it's running, **Networking** → move the static IP to the new instance (the domain then points to it), check the site, and delete the old instance. Changes made since that snapshot are lost.

### Monthly: test a snapshot restore

Create a new instance from the latest snapshot, connect to it, and run `docker compose -f ~/music-min-organizer/docker-compose.prod.yml ps`: both services should be running. Then delete the test instance (it costs money while it exists). Don't move the static IP for this test.
