#!/bin/bash
set -euo pipefail
release_id=${1:?Provide 12-character release ID}
expected_hash=${2:?Provide SHA256 of release artifact}
[[ "$release_id" =~ ^[0-9a-f]{12}$ ]] || exit 2
[[ "$expected_hash" =~ ^[0-9a-fA-F]{64}$ ]] || exit 2
base=/srv/ora-next-g
artifact="/tmp/ora-release-$release_id.tar.gz"
release="$base/releases/$release_id"
test -f "$artifact"
printf '%s  %s\n' "$expected_hash" "$artifact" | sha256sum --check --status
test ! -e "$release"
install -d -m 755 "$base/releases" "$release"
python3.12 - "$artifact" "$release" <<'PY'
import sys
import tarfile
with tarfile.open(sys.argv[1], "r:gz") as archive:
    archive.extractall(sys.argv[2], filter="data")
PY
test -f "$release/backend/requirements.lock"
test -f "$release/frontend/index.html"
chown -R root:root "$release"
if [ -d "$base/private-assets/local-ora-assets" ]; then
  install -d -m 755 "$release/frontend/local-ora-assets"
  cp -a "$base/private-assets/local-ora-assets/." "$release/frontend/local-ora-assets/"
  chown -R root:root "$release/frontend/local-ora-assets"
fi
if [ ! -x "$base/venv/bin/python" ]; then python3.12 -m venv "$base/venv"; fi
"$base/venv/bin/python" -m pip install --disable-pip-version-check -q -r "$release/backend/requirements.lock"
if [ -L "$base/current" ]; then /usr/local/sbin/ora-backup; fi
(
  cd "$release/backend"
  runuser -u ora-next-g -- bash -c 'set -a; source /etc/ora-next-g/backend.env; set +a; /srv/ora-next-g/venv/bin/alembic upgrade head'
)
old=''
if [ -L "$base/current" ]; then old=$(readlink -f "$base/current"); fi
ln -sfn "$release" "$base/current.next"
mv -Tf "$base/current.next" "$base/current"
if systemctl restart ora-next-g-backend && curl -fsS --retry 8 --retry-connrefused --retry-delay 1 --max-time 8 http://127.0.0.1:8000/api/v1/health >/dev/null; then
  if [ -n "$old" ]; then ln -sfn "$old" "$base/previous"; fi
  rm -f "$artifact"
  echo DEPLOY_OK
else
  if [ -n "$old" ]; then
    ln -sfn "$old" "$base/current.next"
    mv -Tf "$base/current.next" "$base/current"
    systemctl restart ora-next-g-backend
  else
    systemctl stop ora-next-g-backend || true
    rm -f "$base/current"
  fi
  echo 'Deployment failed; application release restored' >&2
  exit 1
fi
