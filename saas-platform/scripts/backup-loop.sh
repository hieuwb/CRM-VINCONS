#!/bin/sh
set -eu

apk add --no-cache postgresql16-client aws-cli tar gzip >/dev/null

mkdir -p /backups/postgres /backups/files /backups/logs

log() {
  printf '%s %s\n' "$(date -Iseconds)" "$*" | tee -a /backups/logs/backup.log
}

backup_postgres() {
  ts="$(date +%Y%m%d-%H%M%S)"
  out="/backups/postgres/postgres-${ts}.sql.gz"
  log "Bat dau backup PostgreSQL: ${out}"
  PGPASSWORD="$POSTGRES_PASSWORD" pg_dump -h postgres -U "$POSTGRES_USER" "$POSTGRES_DB" | gzip > "$out"
  upload_remote "$out" "postgres/postgres-${ts}.sql.gz"
  log "Backup PostgreSQL thanh cong"
}

backup_files() {
  ts="$(date +%Y%m%d-%H%M%S)"
  out="/backups/files/storage-${ts}.tar.gz"
  log "Bat dau backup File Storage: ${out}"
  tar -czf "$out" -C /storage .
  upload_remote "$out" "files/storage-${ts}.tar.gz"
  log "Backup File Storage thanh cong"
}

upload_remote() {
  file="$1"
  key="$2"
  if [ -z "${BACKUP_REMOTE_BUCKET:-}" ]; then
    log "Chua cau hinh bucket backup ngoai VPS, bo qua upload remote"
    return 0
  fi
  export AWS_ACCESS_KEY_ID="$BACKUP_REMOTE_ACCESS_KEY_ID"
  export AWS_SECRET_ACCESS_KEY="$BACKUP_REMOTE_SECRET_ACCESS_KEY"
  export AWS_DEFAULT_REGION="$BACKUP_REMOTE_REGION"
  endpoint_arg=""
  if [ -n "${BACKUP_REMOTE_ENDPOINT:-}" ]; then
    endpoint_arg="--endpoint-url ${BACKUP_REMOTE_ENDPOINT}"
  fi
  # shellcheck disable=SC2086
  aws s3 cp "$file" "s3://${BACKUP_REMOTE_BUCKET}/${key}" $endpoint_arg
}

cleanup_old() {
  find /backups -type f -mtime +"${BACKUP_RETENTION_DAYS:-30}" -delete || true
}

while true; do
  if backup_postgres && backup_files; then
    cleanup_old
  else
    log "Backup that bai, can kiem tra ngay"
  fi
  sleep 21600
done
