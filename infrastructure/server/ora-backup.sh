#!/bin/bash
set -euo pipefail
umask 077
directory=/var/backups/ora-next-g
install -d -o postgres -g postgres -m 700 "$directory"
file="$directory/ora-dev-$(date -u +%Y%m%dT%H%M%SZ).dump"
runuser -u postgres -- pg_dump -Fc --file "$file" ora_next_g_dev
sha256sum "$file" >"$file.sha256"
find "$directory" -maxdepth 1 -type f \( -name 'ora-dev-*.dump' -o -name 'ora-dev-*.dump.sha256' \) -mtime +7 -delete
printf 'BACKUP_OK %s\n' "$(basename "$file")"
