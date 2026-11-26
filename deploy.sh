#!/usr/bin/env bash
# Update the app on the server (see plans/runbook.md).
#
#   ./deploy.sh            deploy the latest main from GitHub
#   ./deploy.sh <commit>   deploy an older commit (rollback); run ./deploy.sh again to go back to latest
#
# The database and chord sheets in ./data are never touched. If the build fails,
# the running app keeps running unchanged.
set -euo pipefail

cd "$(dirname "$0")"
compose=(docker compose -f docker-compose.prod.yml)

if [ ! -f .env ]; then
  echo "No .env file here. Create it first (plans/runbook.md, step 6)." >&2
  exit 1
fi

echo "==> Getting the code"
git fetch --quiet origin
if [ $# -ge 1 ]; then
  git checkout --quiet --detach "$1"
  echo "    Rolled back to: $(git log -1 --oneline)"
else
  git checkout --quiet main
  git pull --quiet --ff-only origin main
  echo "    Latest main: $(git log -1 --oneline)"
fi

echo "==> Building and restarting (the app is down for a few seconds)"
"${compose[@]}" up --build -d

echo "==> Removing old images"
docker image prune -f > /dev/null

echo "==> Status"
"${compose[@]}" ps
echo "Done."
