#!/usr/bin/env bash
# Deploys the committed HEAD to our server over SSH. Run from Git Bash on the dev machine:
#
#   bash deploy/deploy.sh             build, back up the database, upload, restart, check
#   bash deploy/deploy.sh --rollback  bring back the image that was live before the last deploy
#
# Needs deploy/server.env (see server.env.example), Docker running and an SSH key on the server.
# The image is built here: the server has under 1 GB of RAM and is shared with another app (wallet),
# so only the coffee-app container is ever restarted.
set -euo pipefail
cd "$(dirname "$0")/.."

[ -f deploy/server.env ] || { echo "No deploy/server.env: copy deploy/server.env.example and fill it in"; exit 1; }
. deploy/server.env
: "${SSH_HOST:?}" "${SSH_PORT:?}" "${REMOTE_DIR:?}"

remote() { ssh -o BatchMode=yes -o ConnectTimeout=20 -p "$SSH_PORT" "$SSH_HOST" "$@"; }

MODE="${1:-deploy}"
TAG="$(git rev-parse --short HEAD)"

case "$MODE" in
  deploy)
    git diff --quiet HEAD -- backend frontend docker || echo "! Uncommitted changes are NOT deployed, only commit $TAG"
    echo "==> Building coffee-shop:$TAG"
    # From the commit itself, so nothing local (secrets, unfinished work) gets into the image.
    git -c core.autocrlf=false archive HEAD |
      docker build --platform linux/amd64 -f docker/prod.Dockerfile -t "coffee-shop:$TAG" -
    echo "==> Uploading the image"
    docker save "coffee-shop:$TAG" | gzip -1 | remote 'gunzip | docker load'
    ;;
  --rollback) ;;
  *) echo "Usage: deploy.sh [--rollback]"; exit 1 ;;
esac

remote bash -s -- "$MODE" "$TAG" "$REMOTE_DIR" <<'REMOTE'
set -euo pipefail
MODE=$1 TAG=$2
cd "$3"

wait_healthy() {
  for _ in $(seq 60); do
    case "$(docker inspect -f '{{.State.Health.Status}}' "$(docker compose ps -q coffee-app)" 2>/dev/null || true)" in
      healthy) return 0 ;;
      unhealthy) return 1 ;;
    esac
    sleep 5
  done
  return 1
}

if [ "$MODE" = "--rollback" ]; then
  docker image inspect coffee-shop:previous >/dev/null
  docker tag coffee-shop:previous coffee-shop:prod
  docker compose up -d --no-deps coffee-app </dev/null
  wait_healthy && echo "==> Rolled back. The database is not touched: dumps are in /root/backups"
  exit
fi

mkdir -p /root/backups
DUMP="/root/backups/coffee-$(date +%F-%H%M%S)-before-$TAG.sql.gz"
echo "==> Database backup: $DUMP"
(umask 077; docker compose exec -T coffee-db pg_dump -U coffeeshop coffeeshop </dev/null | gzip > "$DUMP")
[ "$(gunzip -c "$DUMP" | grep -c '^COPY ')" -gt 0 ] || { echo "The backup is empty, stopping"; exit 1; }

# Deploying the same image again must not overwrite the one to roll back to.
if [ "$(docker image inspect -f '{{.Id}}' coffee-shop:prod)" != "$(docker image inspect -f '{{.Id}}' "coffee-shop:$TAG")" ]; then
  docker tag coffee-shop:prod coffee-shop:previous
fi
docker tag "coffee-shop:$TAG" coffee-shop:prod
echo "==> Restarting coffee-app"
docker compose up -d --no-deps coffee-app </dev/null

if ! wait_healthy; then
  echo "!! The new version did not start, returning the previous one"
  docker compose logs --tail 60 coffee-app </dev/null
  docker tag coffee-shop:previous coffee-shop:prod
  docker compose up -d --no-deps coffee-app </dev/null
  exit 1
fi

docker compose exec -T coffee-db psql -U coffeeshop -d coffeeshop -Atc \
  "select 'Database schema: v' || version from flyway_schema_history where success order by installed_rank desc limit 1" </dev/null
URL=$(sed -n 's/^BACKEND_URL=//p' .env)
echo "==> $URL answers $(curl -s -o /dev/null -m 30 -w '%{http_code}' "$URL/")"
docker ps --format '{{.Names}}: {{.Status}}'
REMOTE
