#!/usr/bin/env bash
# Update the app on the server (see plans/runbook.md). Normally the CD pipeline
# (.github/workflows/cd.yml) runs this over SSH; it also works by hand on the server:
#
#   ./deploy.sh            deploy the latest main
#   ./deploy.sh <commit>   deploy another commit, for example to roll back (short SHAs work)
#   ./deploy.sh current    print the commit that is deployed now
#
# The server never builds the app. It pulls the image the CD pipeline built for that commit
# (ghcr.io/jjlimin/music-min-organizer:<commit>), so only commits the pipeline built can be
# deployed. The deployed commit is kept as IMAGE_TAG in .env.
#
# The database and chord sheets in ./data are never touched. If the image can't be pulled,
# the running app keeps running unchanged.
#
# --ssh: used only as the forced command of the pipeline's SSH key (runbook, Part C). The key
# can then run nothing on the server except "deploy <full commit SHA>" and "current".
set -euo pipefail

IMAGE=ghcr.io/jjlimin/music-min-organizer
HEALTH_WAIT_SECONDS=90

# Everything is inside main(), which bash reads whole before running it: the "git pull" below
# may replace this file while it runs, and the new version only takes effect next time.
main() {
  cd "$(dirname "$0")"

  if [ ! -f .env ]; then
    echo "No .env file here. Create it first (plans/runbook.md, step 7)." >&2
    exit 1
  fi

  if [ "${1:-}" = "--ssh" ]; then
    from_ssh
  elif [ "${1:-}" = "current" ]; then
    current
  else
    deploy "${1:-}"
  fi
}

# Only the two commands the pipeline needs, with a strictly checked argument.
from_ssh() {
  # Splits on spaces into at most three words; the third catches anything extra.
  read -r cmd arg extra <<< "${SSH_ORIGINAL_COMMAND:-}"
  if [ "$cmd" = "current" ] && [ -z "$arg" ]; then
    current
  elif [ "$cmd" = "deploy" ] && [[ "$arg" =~ ^[0-9a-f]{40}$ ]] && [ -z "$extra" ]; then
    deploy "$arg"
  else
    echo "Refused. This key may only run: current | deploy <40-character commit SHA>" >&2
    exit 1
  fi
}

current() {
  sed -n 's/^IMAGE_TAG=//p' .env | tail -n 1
}

deploy() {
  local compose=(docker compose -f docker-compose.prod.yml)
  local previous
  previous="$(current)"

  echo "==> Updating the config files (compose file, Caddyfile, this script) to the latest main"
  git fetch --quiet origin
  git checkout --quiet main
  git pull --quiet --ff-only origin main

  local sha
  if [ -n "$1" ]; then
    sha="$(git rev-parse --verify --quiet "$1^{commit}")" || {
      echo "Unknown commit: $1" >&2
      exit 1
    }
  else
    sha="$(git rev-parse HEAD)"
  fi
  echo "    Deploying: $(git log -1 --format='%h %s' "$sha")"

  echo "==> Pulling the image for that commit"
  if ! docker pull --quiet "$IMAGE:$sha" > /dev/null; then
    echo "No image for $sha. Only commits the CD pipeline built have one:" >&2
    echo "run the CD workflow for this commit first (runbook, Part B)." >&2
    exit 1
  fi

  echo "==> Restarting (the app is down for a second or two)"
  if grep -q '^IMAGE_TAG=' .env; then
    sed -i "s/^IMAGE_TAG=.*/IMAGE_TAG=$sha/" .env
  else
    echo "IMAGE_TAG=$sha" >> .env
  fi
  "${compose[@]}" up -d --remove-orphans

  echo "==> Waiting for the app's health check"
  local container status waited=0
  container="$("${compose[@]}" ps -q app)"
  while true; do
    status="$(docker inspect --format '{{.State.Health.Status}}' "$container")"
    [ "$status" = "healthy" ] && break
    if [ "$status" = "unhealthy" ] || [ "$waited" -ge "$HEALTH_WAIT_SECONDS" ]; then
      echo "The new version is not healthy (status: $status)." >&2
      [ -n "$previous" ] && echo "Roll back with:  ./deploy.sh $previous" >&2
      exit 1
    fi
    sleep 3
    waited=$((waited + 3))
  done

  echo "==> Removing old images"
  docker image prune -af --filter "until=168h" > /dev/null

  "${compose[@]}" ps
  echo "Done: $sha is live."
}

main "$@"
