#!/bin/sh
# Roda na VPS, em /opt/alxclips (depois de copiar o código e o .env). Pode rodar de novo a cada atualização.
set -e
cd "$(dirname "$0")/../.."
export COMPOSE_FILE=docker-compose.yml:docker-compose.vps.yml
docker compose up -d --wait
CI=true pnpm install --frozen-lockfile
pnpm exec tsx --env-file=.env packages/db/src/cli-migrate.ts
pnpm --filter @alx/web build

servico() { # nome, pasta, comando
  cat > "/etc/systemd/system/alx-$1.service" <<UNIT
[Unit]
Description=ALXclips $1
After=docker.service network-online.target
Wants=network-online.target
Requires=docker.service

[Service]
WorkingDirectory=/opt/alxclips/$2
ExecStart=$3
Environment=NODE_ENV=production
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
UNIT
}
servico web apps/web "/usr/local/bin/pnpm exec next start -H 127.0.0.1 -p 3000"
servico worker apps/worker "/usr/local/bin/pnpm start"
servico realtime apps/realtime "/usr/local/bin/pnpm start"
systemctl daemon-reload
systemctl enable -q alx-web alx-worker alx-realtime
systemctl restart alx-web alx-worker alx-realtime
