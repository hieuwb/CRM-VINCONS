#!/bin/sh
set -eu

apk add --no-cache docker-cli docker-cli-compose >/dev/null

if [ "${AUTO_UPDATE_ENABLED:-false}" != "true" ]; then
  echo "Auto update dang tat. Dat AUTO_UPDATE_ENABLED=true neu muon bat."
  tail -f /dev/null
fi

while true; do
  echo "$(date -Iseconds) Kiem tra update..."
  docker compose pull backend ai-gateway nginx || true
  docker compose up -d --remove-orphans || true
  sleep 3600
done
