#!/bin/bash
set -euo pipefail
base=/srv/ora-next-g
target=$(readlink -f "$base/previous")
case "$target" in "$base"/releases/*) ;; *) echo 'No previous release available' >&2; exit 2;; esac
old=$(readlink -f "$base/current")
ln -sfn "$target" "$base/current.next"
mv -Tf "$base/current.next" "$base/current"
if systemctl restart ora-next-g-backend && curl -fsS --retry 8 --retry-connrefused --retry-delay 1 --max-time 8 http://127.0.0.1:8000/api/v1/health >/dev/null; then
  ln -sfn "$old" "$base/previous"
  echo ROLLBACK_OK
else
  ln -sfn "$old" "$base/current.next"
  mv -Tf "$base/current.next" "$base/current"
  systemctl restart ora-next-g-backend
  echo 'Rollback failed; original release restored' >&2
  exit 1
fi
