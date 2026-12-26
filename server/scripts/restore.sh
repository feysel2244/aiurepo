#!/usr/bin/env bash
# Restore only a trusted archive into a new database and an empty private upload directory.
set -euo pipefail
umask 077
options="${MYSQL_RESTORE_OPTIONS:?Absolute path to a protected MySQL client options file required}"
uploads="${UPLOAD_DIR:?Absolute private upload directory required}"
snapshot="${1:?Path to a backup directory required}"
[[ "$options" = /* && "$uploads" = /* ]]
[[ -f "$snapshot/database.sql.gz" && -f "$snapshot/uploads.tar.gz" ]]
mkdir -p -- "$uploads"
[[ -z "$(find "$uploads" -mindepth 1 -maxdepth 1 -print -quit)" ]] || { echo "Upload directory must be empty."; exit 1; }
existing="$(mysql --defaults-extra-file="$options" --batch --skip-column-names -e "SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME='aiu_archive'")"
[[ -z "$existing" ]] || { echo "Restore requires a fresh database."; exit 1; }
gzip -t "$snapshot/database.sql.gz"
tar -tzf "$snapshot/uploads.tar.gz" > /dev/null
gzip -dc "$snapshot/database.sql.gz" | mysql --defaults-extra-file="$options"
tar -C "$uploads" --no-same-owner --no-same-permissions -xzf "$snapshot/uploads.tar.gz"
printf 'Restore finished. Recreate application grants and check file access before opening the archive.\n'
