#!/bin/sh
# Grava no .env os dados dos avisos, sem precisar abrir o arquivo. Le duas linhas da entrada: o e-mail que recebe os
# avisos e o endereco de sinal do Healthchecks.io (linha vazia mantem o que ja esta). Chamado por
# configurar-vigia.cmd, no PC. Nunca mostra valores. ALX_DIR e ALX_COPIAS so existem para o teste.
set -eu
cd "${ALX_DIR:-/opt/alxclips}"
copias="${ALX_COPIAS:-/root/backups}"
ler() { IFS= read -r v || true; printf '%s' "$v" | tr -d '\r'; }
email=$(ler)
sinal=$(ler)

# so caracteres que nao mudam o sentido de nada dentro do .env
if [ -n "$email" ] && ! printf '%s' "$email" | grep -qE '^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$'; then
  echo "E-mail invalido: nada foi mudado."; exit 1
fi
if [ -n "$sinal" ] && ! printf '%s' "$sinal" | grep -qE '^https://[A-Za-z0-9./_-]+$'; then
  echo "Endereco de sinal invalido: nada foi mudado."; exit 1
fi

umask 077
mkdir -p "$copias"
cp .env "$copias/env-antes-do-vigia"   # uma copia so, trocada a cada vez
tmp=$(mktemp)
trap 'rm -f "$tmp"' EXIT
cp .env "$tmp"
definir() { # nome, valor
  [ -n "$2" ] || return 0
  grep -v "^$1=" "$tmp" > "$tmp.novo" || true
  cat "$tmp.novo" > "$tmp"; rm -f "$tmp.novo"
  sed -i -e '$a\' "$tmp"                 # garante o fim de linha antes de acrescentar
  printf '%s=%s\n' "$1" "$2" >> "$tmp"
  echo "gravado: $1"
}
definir ALERT_EMAIL "$email"
definir HEALTHCHECK_URL "$sinal"
cat "$tmp" > .env                         # mantem dono e permissao do arquivo
