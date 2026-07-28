#!/bin/sh
set -eu

if [ "$#" -lt 1 ]; then
  echo "Dung: ./scripts/restore.sh /duong-dan/postgres.sql.gz [storage.tar.gz]"
  exit 1
fi

POSTGRES_BACKUP="$1"
STORAGE_BACKUP="${2:-}"

echo "Canh bao: restore se ghi de database hien tai."
echo "Nhan Ctrl+C de huy, doi 10 giay..."
sleep 10

docker compose exec -T postgres sh -c "PGPASSWORD=\$POSTGRES_PASSWORD psql -U \$POSTGRES_USER -d \$POSTGRES_DB -c 'select pg_terminate_backend(pid) from pg_stat_activity where datname = current_database() and pid <> pg_backend_pid();'"
gunzip -c "$POSTGRES_BACKUP" | docker compose exec -T postgres sh -c "PGPASSWORD=\$POSTGRES_PASSWORD psql -U \$POSTGRES_USER -d \$POSTGRES_DB"

if [ -n "$STORAGE_BACKUP" ]; then
  rm -rf ./storage/*
  tar -xzf "$STORAGE_BACKUP" -C ./storage
fi

echo "Restore xong."
