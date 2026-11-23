#!/bin/bash
# Installation ou mise à jour du back-office sur le VPS (lancé par deploy-admin.ps1).
# Fichiers reçus dans /tmp/portfolio-admin/ : admin-server.mjs, admin.html, admin.js,
# content.default.json, portfolio-admin.service, nginx-admin.conf, set-password.sh
set -euo pipefail
SRC=/tmp/portfolio-admin

# Node.js (paquet Debian)
command -v node >/dev/null || { apt-get update -qq; DEBIAN_FRONTEND=noninteractive apt-get install -y -qq nodejs; }

# Compte système dédié, sans connexion possible
id portfolio-admin >/dev/null 2>&1 || useradd --system --home /nonexistent --shell /usr/sbin/nologin portfolio-admin

# Code (lecture seule pour le service) et contenus (seul dossier modifiable)
install -d -m 755 /opt/portfolio-admin
install -m 644 "$SRC/admin-server.mjs" "$SRC/admin.html" "$SRC/admin.js" "$SRC/content.default.json" /opt/portfolio-admin/
install -d -m 750 -o portfolio-admin -g portfolio-admin /var/lib/portfolio /var/lib/portfolio/history
install -d -m 750 -o root -g portfolio-admin /etc/portfolio-admin
install -m 755 "$SRC/set-password.sh" /usr/local/bin/portfolio-admin-password

# Service
install -m 644 "$SRC/portfolio-admin.service" /etc/systemd/system/portfolio-admin.service
systemctl daemon-reload
systemctl enable portfolio-admin >/dev/null 2>&1
systemctl restart portfolio-admin

# Nginx : routes /api/ et /admin/ vers le service (ajoutées une seule fois)
install -m 644 "$SRC/nginx-admin.conf" /etc/nginx/snippets/portfolio-admin.conf
CONF=/etc/nginx/sites-enabled/portfolio.conf
if ! grep -q "snippets/portfolio-admin.conf" "$CONF"; then
  cp "$CONF" "/root/portfolio.conf.avant-back-office.$(date +%Y%m%d%H%M%S)"
  sed -i '0,/charset utf-8;/s//charset utf-8;\n\n    include snippets\/portfolio-admin.conf;/' "$CONF"
fi
nginx -t -q && systemctl reload nginx

sleep 1
systemctl is-active --quiet portfolio-admin && echo "Service portfolio-admin : actif" || { journalctl -u portfolio-admin -n 20 --no-pager; exit 1; }
[ -s /etc/portfolio-admin/env ] && echo "Mot de passe : configuré" || echo "Mot de passe : À CHOISIR (ssh -t root@45.147.96.184 portfolio-admin-password)"
rm -rf "$SRC"
