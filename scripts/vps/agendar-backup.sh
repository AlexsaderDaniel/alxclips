#!/bin/sh
# Agenda a cópia do banco para todo dia às 04:30 (hora do servidor). Pode rodar de novo; não reinicia nada do app.
set -eu

cat > /etc/systemd/system/alx-backup.service <<UNIT
[Unit]
Description=ALXclips copia do banco
After=docker.service
Requires=docker.service

[Service]
Type=oneshot
ExecStart=/bin/sh /opt/alxclips/scripts/vps/backup.sh
UNIT

cat > /etc/systemd/system/alx-backup.timer <<UNIT
[Unit]
Description=ALXclips copia do banco, todo dia

[Timer]
OnCalendar=*-*-* 04:30:00
# servidor desligado na hora: roda quando voltar
Persistent=true

[Install]
WantedBy=timers.target
UNIT

systemctl daemon-reload
systemctl enable -q --now alx-backup.timer
