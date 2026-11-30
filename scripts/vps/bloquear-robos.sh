#!/bin/sh
# Bloqueia por um tempo quem insiste em entrar por SSH sem conseguir (fail2ban). Roda na VPS, como root, e pode rodar
# de novo. Ver quem está bloqueado: fail2ban-client status sshd. Liberar um endereço: fail2ban-client unban ENDERECO.
# Desligar: systemctl disable --now fail2ban
set -eu
# NEEDRESTART_MODE=l: instalar não pode reiniciar o Docker nem os serviços do site
export DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=l
command -v fail2ban-client >/dev/null || { apt-get update -qq; apt-get install -y -qq fail2ban >/dev/null; }

cat > /etc/fail2ban/jail.d/alxclips.conf <<CONF
[DEFAULT]
bantime = 1h
findtime = 10m
maxretry = 5
# quem volta a insistir fica cada vez mais tempo bloqueado, até 1 semana
bantime.increment = true
bantime.maxtime = 1w
ignoreip = 127.0.0.1/8 ::1

[sshd]
enabled = true
backend = systemd
# a entrada por senha está desligada: o modo agressivo conta também quem desiste sem se autenticar
mode = aggressive
CONF

fail2ban-client -t >/dev/null
systemctl enable -q fail2ban
systemctl restart fail2ban
