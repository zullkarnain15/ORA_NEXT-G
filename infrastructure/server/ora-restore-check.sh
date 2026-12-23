#!/bin/bash
set -euo pipefail
file=$(realpath -e "${1:?Provide a backup file}")
case "$file" in /var/backups/ora-next-g/ora-dev-*.dump) ;; *) echo 'Backup path not allowed' >&2; exit 2;; esac
(cd / && sha256sum -c "$file.sha256" >/dev/null)
database="ora_restore_$(openssl rand -hex 4)"
runuser -u postgres -- createdb "$database"
trap 'runuser -u postgres -- dropdb --if-exists "$database"' EXIT
runuser -u postgres -- pg_restore --exit-on-error --no-owner -d "$database" "$file"
revision=$(runuser -u postgres -- psql -At -d "$database" -c 'SELECT version_num FROM alembic_version')
test "$revision" = 0002_admin_strava_boundaries
printf 'RESTORE_CHECK_OK revision=%s\n' "$revision"
