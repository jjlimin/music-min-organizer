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

Only after step 3's `nslookup` shows `<static-ip>`, and after the CD pipeline has built the latest `main` once (Part C):

```bash
./deploy.sh
```

Then watch Caddy get the certificate (look for `certificate obtained successfully`, then press **Ctrl+C** to stop watching; the app keeps running):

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
| Deploy the latest `main` by hand | `./deploy.sh` |
| Which commit is live? | `./deploy.sh current` |
| Is it running? | `docker compose -f docker-compose.prod.yml ps` |
| App logs (Ctrl+C to stop watching) | `docker compose -f docker-compose.prod.yml logs -f app` |
| Caddy logs (HTTPS, certificates) | `docker compose -f docker-compose.prod.yml logs -f caddy` |
| Restart without updating | `docker compose -f docker-compose.prod.yml restart` |
| Disk space left | `df -h /` |

### Update the app

The CD pipeline does this; nothing needs SSH.

1. Build the feature locally and merge it to `main` (branch → PR → tests → merge).
2. CI runs on `main`. When it's green, the **CD** workflow builds the image and then waits.
3. When nobody is in the middle of a service: GitHub → **Actions** → the waiting **CD** run → **Review deployments** → tick `production` → **Approve and deploy**.
4. The run deploys, then checks that `https://<your-domain>/api/health` reports the new commit. Green means live. Red means it failed and rolled back on its own (the run summary says to which commit).

By hand on the server, `./deploy.sh` does the same for the latest `main`, as long as CD has built that commit's image.

### Before a risky update: manual snapshot

Lightsail console → instance → **Snapshots** → **Create snapshot**. Always do this before deploying a database change.

### Roll back

**Code problem** (under a minute, nothing is rebuilt). Find the last good commit (GitHub → **Commits**, or `git log --oneline -10`), then either:

- GitHub → **Actions** → **CD** → **Run workflow**, enter the commit, run, then approve it like any deploy; or
- on the server: `./deploy.sh <commit>`

When the fix is merged to `main`, the next CD run deploys it as usual.

**Data problem:** Lightsail console → **Snapshots** → pick last night's snapshot → **Create new instance**. When it's running, **Networking** → move the static IP to the new instance (the domain then points to it), check the site, and delete the old instance. Changes made since that snapshot are lost.

### Monthly: test a snapshot restore

Create a new instance from the latest snapshot, connect to it, and run `docker compose -f ~/music-min-organizer/docker-compose.prod.yml ps`: both services should be running. Then delete the test instance (it costs money while it exists). Don't move the static IP for this test.

---

## Part C: Set up the CD pipeline (once)

The pipeline (`.github/workflows/cd.yml`) logs in to the server with its own SSH key. That key is locked: the server runs `deploy.sh --ssh` for it whatever it asks, and `deploy.sh` only accepts `current` or `deploy <full commit SHA>`. Even if the key leaked, it couldn't open a shell.

Steps C1–C3 can be done before the pipeline's pull request is merged; C4 after.

### C1. Create the pipeline's SSH key (on your own computer)

In PowerShell:

```
ssh-keygen -t ed25519 -f $HOME\cd_deploy_key -N '""' -C "github-actions-cd"
Get-Content $HOME\cd_deploy_key.pub
```

Copy the printed `ssh-ed25519 ...` line. On the server (**Connect using SSH**), add it with the lock in front, replacing `<public key line>`:

```bash
echo "restrict,command=\"$HOME/music-min-organizer/deploy.sh --ssh\" <public key line>" >> ~/.ssh/authorized_keys
tail -n 1 ~/.ssh/authorized_keys   # one line: restrict,command="/home/ubuntu/...deploy.sh --ssh" ssh-ed25519 ...
```

### C2. Get the server's host key (on the server)

So the pipeline can tell the real server from an impostor. Replace `<static-ip>`:

```bash
echo "<static-ip> $(cut -d' ' -f1,2 /etc/ssh/ssh_host_ed25519_key.pub)"
```

Copy the printed line.

### C3. Create the `production` environment (GitHub)

Repo → **Settings** → **Environments** → **New environment** → name `production`:

- **Required reviewers:** tick it, add yourself. Leave **Prevent self-review** unticked (you are the only reviewer). **Save protection rules.**
- **Deployment branches and tags:** **Selected branches and tags** → add `main`.
- **Environment secrets** → **Add environment secret**:
  - `DEPLOY_SSH_KEY`: the whole private key. In PowerShell: `Get-Content $HOME\cd_deploy_key -Raw | Set-Clipboard`, then paste.
- **Environment variables** → **Add environment variable**:
  - `DEPLOY_HOST`: `<static-ip>`
  - `DEPLOY_SSH_USER`: `ubuntu`
  - `DEPLOY_KNOWN_HOSTS`: the line from C2
  - `APP_URL`: `https://<your-domain>` (no `/` at the end)

Then delete the key files from your computer; GitHub holds the only copy it needs:

```
Remove-Item $HOME\cd_deploy_key, $HOME\cd_deploy_key.pub
```

### C4. First run (after the pull request is merged)

1. On the server, get the new `deploy.sh` and compose file (the locked key runs the server's copy):

   ```bash
   cd ~/music-min-organizer && git pull --ff-only
   ```

2. Wait for CI on `main`, then the **CD** run. Its **Build and push** job creates the image package, and **Deploy** waits for approval.
3. **Before approving**, make the package public so the server can pull it without a password (the repo is public, so the image holds nothing that isn't already public; secrets live only in the server's `.env`): your GitHub profile → **Packages** → `music-min-organizer` → **Package settings** → **Change visibility** → **Public**.
4. Approve the deploy. The run should turn green, and `https://<your-domain>/api/health` should show the new commit as `version`.

The first run has no previous version recorded, so it can't roll back on its own. From the second run on, it can.
