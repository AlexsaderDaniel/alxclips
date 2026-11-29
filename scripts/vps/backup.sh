#!/bin/sh
# Cópia diária do banco, na VPS (contas, cortes, projetos, créditos, pagamentos). Os vídeos não entram.
# Rodar à mão: sh scripts/vps/backup.sh
# Voltar uma cópia (apaga o que mudou depois dela; pare o site e o worker antes):
#   docker compose exec -T postgres pg_restore -U postgres -d alx --clean --if-exists < /var/backups/alxclips/ARQUIVO.dump
# shortcut: a cópia fica no próprio servidor; perder o servidor perde as cópias. Levar para fora quando houver para onde.
set -eu
cd "$(dirname "$0")/../.."
export COMPOSE_FILE=docker-compose.yml:docker-compose.vps.yml
DIR=/var/backups/alxclips
DIAS=14

umask 077
# o site (usuário alx) vê os nomes e as datas para a tela Saúde, mas não lê o conteúdo: os arquivos são só do root
install -d -m 750 -g alx "$DIR"
tmp="$DIR/.parcial"
trap 'rm -f "$tmp"' EXIT
docker compose exec -T postgres pg_dump -U postgres -Fc alx > "$tmp"
# só vale se o arquivo puder ser lido de volta
docker compose exec -T postgres pg_restore --list < "$tmp" > /dev/null
mv "$tmp" "$DIR/alx-$(date +%Y%m%d-%H%M%S).dump"
# apaga as antigas só depois de uma nova dar certo; as feitas à mão antes de publicar (/root/backups) têm o mesmo prazo
for pasta in "$DIR" /root/backups; do
  [ ! -d "$pasta" ] || find "$pasta" -maxdepth 1 -name 'alx-*.dump' -mtime +$((DIAS - 1)) -delete
done
