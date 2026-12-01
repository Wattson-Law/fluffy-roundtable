#!/bin/sh
# First install only. Never touches SSH policy, firewall, ports 443/3000/8080, or an existing tunnel.
set -eu
[ "$(id -u)" = 0 ] || { echo 'Run once as host administrator' >&2; exit 1; }
cd "$(dirname "$0")"
base=/opt/fluffy-roundtable; config=/etc/fluffy-roundtable; lib=/usr/local/lib/fluffy-roundtable
for path in "$base" "$config" "$lib" /var/lib/fluffy-publish /etc/systemd/system/fluffy-roundtable.service /etc/systemd/system/fluffy-roundtable-release.path /etc/systemd/system/fluffy-roundtable-release.service; do
  if [ -e "$path" ] || [ -L "$path" ]; then echo 'Existing installation or path collision; refusing to overwrite' >&2; exit 1; fi
done
if getent passwd fluffy-publish >/dev/null || getent group fluffy-publish >/dev/null || getent passwd fluffy-room >/dev/null || [ -n "$(ss -H -ltn 'sport = :3100')" ]; then echo 'Identity or port is already in use' >&2; exit 1; fi
node -e 'if(+process.versions.node.split(".")[0]<22)process.exit(1)'
for file in start.sh receive.py fluffy-roundtable.service fluffy-roundtable-release.service fluffy-roundtable-release.path; do test -f "$file"; done
useradd --system --user-group --no-create-home --home-dir /var/lib/fluffy-publish --shell /bin/sh fluffy-publish
install -d -m 0755 -o root -g root /var/lib/fluffy-publish "$lib"
install -d -m 0755 -o fluffy-publish -g fluffy-publish "$base" "$base/releases"
install -o fluffy-publish -g fluffy-publish -m 0644 /dev/null "$base/restart"
install -d -m 0700 -o root -g root "$config"
python3 - <<'PY'
import os,secrets
fd=os.open('/etc/fluffy-roundtable/review.env',os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600)
with os.fdopen(fd,'w') as f:
    f.write('REVIEW_ORIGIN=http://127.0.0.1:3100\nREVIEW_PREVIEW_ONLY=1\nREVIEW_INVITE='+secrets.token_urlsafe(36)+'\n')
PY
install -m 0644 start.sh receive.py "$lib/"
install -m 0644 fluffy-roundtable.service fluffy-roundtable-release.service fluffy-roundtable-release.path /etc/systemd/system/
systemctl daemon-reload
systemctl enable fluffy-roundtable.service
systemctl enable --now fluffy-roundtable-release.path
printf '%s\n' 'Prepared the isolated loopback receiver; no public route or SSH key installed.'
