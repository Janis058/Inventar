#!/usr/bin/env bash
# Run once from a trusted local checkout after installing 2.3.
set -euo pipefail
cd "$(dirname "$0")/.."
project="$(pwd -P)"
if [[ "$EUID" != 0 ]]; then echo "Bitte mit sudo bash scripts/install-updater.sh starten." >&2; exit 1; fi
[[ "$project" =~ ^/[a-zA-Z0-9_./-]+$ ]] || { echo "Projektpfad ohne Leer- und Sonderzeichen verwenden." >&2; exit 1; }
test -f docker-compose.yml && test -s data/lager.db && test -s data/verwaltung.db || { echo "Zuerst Version 2.3 mit Docker Compose starten." >&2; exit 1; }
command -v git >/dev/null
command -v systemctl >/dev/null
docker compose version >/dev/null
/usr/bin/python3 -I - <<'PY'
import sys,sqlite3
assert sys.version_info >= (3,11), "Python 3.11 oder neuer erforderlich"
db=sqlite3.connect("file:data/verwaltung.db?mode=ro",uri=True)
assert db.execute("SELECT phase FROM updates WHERE id=1").fetchone()[0] in ("idle","error"),"Aktiver Update-Vorgang"
db.close()
PY
if [[ -f /var/lib/inventar-updater/pending.json ]]; then echo 'Zuerst laufende Wiederherstellung abschließen.' >&2; exit 1; fi
install -d -m 0755 /usr/local/lib/inventar
install -m 0755 scripts/inventar_update.py /usr/local/lib/inventar/inventar_update.py
cat > /etc/systemd/system/inventar-updater.service <<EOF
[Unit]
Description=Inventar Update-Dienst
After=docker.service network-online.target
Requires=docker.service
Wants=network-online.target

[Service]
Type=simple
ExecStart=/usr/bin/python3 -I /usr/local/lib/inventar/inventar_update.py --project $project --state /var/lib/inventar-updater
StateDirectory=inventar-updater
StateDirectoryMode=0700
UMask=0077
Restart=on-failure
RestartSec=15
NoNewPrivileges=yes
PrivateTmp=yes
ProtectSystem=full

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable inventar-updater.service
systemctl restart inventar-updater.service
systemctl is-active inventar-updater.service
