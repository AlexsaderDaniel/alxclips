#!/bin/sh
# Agenda o vigia (apps/web/scripts/vigia.ts) a cada 5 minutos. Pode rodar de novo; não reinicia nada do app.
# Avisos: ALERT_EMAIL e HEALTHCHECK_URL no .env. Testar o e-mail:
#   cd /opt/alxclips/apps/web && NODE_ENV=production /opt/alxclips/node_modules/.bin/tsx --env-file=../../.env scripts/vigia.ts --teste
# Ver o que ele fez: journalctl -u alx-vigia -n 50. Relatórios: /var/lib/alx/relatorios
set -eu

cat > /etc/systemd/system/alx-vigia.service <<UNIT
[Unit]
Description=ALXclips vigia
# sem Requires: ele precisa rodar justamente quando o Docker ou o site estão parados
After=network-online.target

[Service]
Type=oneshot
WorkingDirectory=/opt/alxclips/apps/web
ExecStart=/opt/alxclips/node_modules/.bin/tsx --env-file-if-exists=../../.env scripts/vigia.ts
Environment=NODE_ENV=production
User=alx
StateDirectory=alx
Environment=HOME=/var/lib/alx
# só para ler os registros dos serviços no relatório
SupplementaryGroups=systemd-journal
NoNewPrivileges=true
PrivateTmp=true
TimeoutStartSec=180
UNIT

cat > /etc/systemd/system/alx-vigia.timer <<UNIT
[Unit]
Description=ALXclips vigia, a cada 5 minutos

[Timer]
OnBootSec=3min
OnUnitActiveSec=5min
# a primeira vez depois de instalar não espera o próximo boot
OnActiveSec=1min

[Install]
WantedBy=timers.target
UNIT

systemctl daemon-reload
systemctl enable -q alx-vigia.timer
systemctl restart alx-vigia.timer
