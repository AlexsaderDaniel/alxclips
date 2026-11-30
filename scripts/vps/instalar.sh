#!/bin/sh
# Roda na VPS, em /opt/alxclips (depois de copiar o código e o .env). Pode rodar de novo a cada atualização.
set -e
cd "$(dirname "$0")/../.."
export COMPOSE_FILE=docker-compose.yml:docker-compose.vps.yml
docker compose up -d --wait
CI=true pnpm install --frozen-lockfile
# endereço do tempo real é gravado no site na hora de compilar
rt=$(sed -n 's/^NEXT_PUBLIC_REALTIME_URL=//p' .env)
[ -z "$rt" ] || export NEXT_PUBLIC_REALTIME_URL="$rt"
pnpm --filter @alx/web build
# compila antes e só então para o worker: o antigo não mexe no banco migrado e a gravação para poucos segundos
systemctl stop alx-worker 2>/dev/null || true
pnpm exec tsx --env-file=.env packages/db/src/cli-migrate.ts || { systemctl start alx-worker; exit 1; }

# os serviços rodam sem root (o ffmpeg abre arquivos enviados por qualquer pessoa)
id alx >/dev/null 2>&1 || useradd --system --home-dir /var/lib/alx --shell /usr/sbin/nologin alx
chown root:alx .env && chmod 640 .env
chown -R alx:alx apps/web/.next tools/whisper/models

servico() { # nome, pasta, comando
  cat > "/etc/systemd/system/alx-$1.service" <<UNIT
[Unit]
Description=ALXclips $1
After=docker.service network-online.target
Wants=network-online.target
Requires=docker.service

[Service]
WorkingDirectory=/opt/alxclips/$2
ExecStart=/opt/alxclips/$3
Environment=NODE_ENV=production
User=alx
StateDirectory=alx
Environment=HOME=/var/lib/alx
NoNewPrivileges=true
PrivateTmp=true
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
UNIT
}
tsx="node_modules/.bin/tsx --env-file-if-exists=../../.env src/main.ts"
servico web apps/web "apps/web/node_modules/.bin/next start -H 127.0.0.1 -p 3000"
servico worker apps/worker "$tsx"
servico realtime apps/realtime "$tsx"
systemctl daemon-reload
systemctl enable -q alx-web alx-worker alx-realtime
systemctl restart alx-web alx-worker alx-realtime

# cópia diária do banco
sh scripts/vps/agendar-backup.sh
# vigia: confere tudo a cada 5 minutos e avisa o dono
sh scripts/vps/agendar-vigia.sh
