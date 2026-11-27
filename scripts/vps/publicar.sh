#!/bin/sh
# Abre o site na internet, com HTTPS, para qualquer conta da Twitch. Roda na VPS:
#   sh /opt/alxclips/scripts/vps/publicar.sh meu.endereco
# Antes, cadastre https://meu.endereco/api/auth/callback no console da Twitch.
# Fechar de novo: ufw delete allow 80/tcp && ufw delete allow 443/tcp
set -e
host=${1:?uso: publicar.sh meu.endereco}
cd /opt/alxclips
sed -i -e '$a\' .env
definir() { sed -i "/^$1=/d" .env; printf '%s=%s\n' "$1" "$2" >> .env; }
# a senha de desenvolvimento do armazenamento não pode ir para a internet (gerada aqui, não aparece na tela)
grep -qE '^S3_SECRET_KEY=.{32,}' .env || definir S3_SECRET_KEY "$(openssl rand -hex 24)"
definir WEB_REDIRECT_URI "https://$host/api/auth/callback"
definir NEXT_PUBLIC_REALTIME_URL "wss://$host/ws"
definir S3_PUBLIC_ENDPOINT "https://$host"

command -v caddy >/dev/null || DEBIAN_FRONTEND=noninteractive apt-get install -y -qq caddy >/dev/null
sed "s/ENDERECO/$host/g" scripts/vps/Caddyfile > /etc/caddy/Caddyfile
# www.<endereço> leva ao endereço principal, se estiver no DNS
! getent hosts "www.$host" >/dev/null || printf '
www.%s {
	redir https://%s{uri} permanent
}
' "$host" "$host" >> /etc/caddy/Caddyfile
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1 || { echo "Caddyfile inválido"; exit 1; }
sh scripts/vps/instalar.sh
ufw allow 80/tcp >/dev/null
ufw allow 443/tcp >/dev/null
systemctl enable -q caddy
systemctl restart caddy
echo "Publicado: https://$host (o certificado pode levar um minuto)"
