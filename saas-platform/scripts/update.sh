#!/bin/sh
set -eu

docker compose pull
docker compose build
docker compose up -d --remove-orphans
docker compose exec backend npm run prisma:migrate
docker compose ps
