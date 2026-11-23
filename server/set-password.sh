#!/bin/bash
# Choisir le mot de passe du back-office. À lancer sur le VPS :
#   ssh -t root@45.147.96.184 portfolio-admin-password
# Le mot de passe n'est ni affiché ni enregistré : seule son empreinte (scrypt) est gardée.
set -euo pipefail
read -r -s -p "Nouveau mot de passe du back-office (12 caractères minimum) : " first; echo
read -r -s -p "Confirme le mot de passe : " second; echo
[ "$first" = "$second" ] || { echo "Les deux mots de passe sont différents." >&2; exit 1; }
hash=$(printf '%s' "$first" | /usr/bin/node /opt/portfolio-admin/admin-server.mjs hash)
unset first second
install -d -m 750 -o root -g portfolio-admin /etc/portfolio-admin
umask 027
printf 'ADMIN_PASSWORD_HASH=%s\n' "$hash" > /etc/portfolio-admin/env
chown root:portfolio-admin /etc/portfolio-admin/env
chmod 640 /etc/portfolio-admin/env
systemctl restart portfolio-admin
echo "Mot de passe enregistré. Back-office : https://clementbertrandportfolio.store/admin/"
