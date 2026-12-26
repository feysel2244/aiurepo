#!/usr/bin/env bash
# Run with the archive stopped or read-only to pair the SQL and file snapshots.
set -euo pipefail
umask 077
options="${MYSQL_BACKUP_OPTIONS:?Absolute path to a protected MySQL client options file required}"
uploads="${UPLOAD_DIR:?Absolute private upload directory required}"
backups="${BACKUP_DIR:?Absolute backup destination required}"
[[ "$options" = /* && "$uploads" = /* && "$backups" = /* && -d "$uploads" ]]
mkdir -p -- "$backups"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
work="$(mktemp -d "$backups/.pending.XXXXXX")"
trap 'rm -rf -- "$work"' EXIT
mysqldump --defaults-extra-file="$options" --single-transaction --no-tablespaces --set-gtid-purged=OFF \
  --skip-add-drop-table --databases aiu_archive | gzip > "$work/database.sql.gz"
tar -C "$uploads" -czf "$work/uploads.tar.gz" .
mv -T -- "$work" "$backups/$stamp"
printf 'Backup written to %s/%s\n' "$backups" "$stamp"
