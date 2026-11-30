# Reerguer o servidor do zero

Para quando o servidor se perdeu. Dá para fazer com o Claude: abra este projeto e diga "o servidor morreu, siga docs/reerguer-servidor.md".

**Volta:** contas, planos, créditos, pagamentos, projetos e a configuração, como estavam na última cópia.
**Não volta:** os vídeos (cortes, envios, exportados) e o que mudou depois da última cópia. Avise as pessoas.

**Antes de apagar ou desistir do servidor velho:** se ele ainda liga, tente tirar uma cópia nova (`baixar-backup.cmd`).

## 0. O que precisa estar à mão
- A **senha do backup** (sem ela as cópias do Drive não abrem).
- A cópia mais nova do banco (`alx-DATA.dump`) e da configuração (`env-DATA.gpg`): pasta `ALXclips-backups` do PC ou do Google Drive. No Drive o banco é `alx-DATA.dump.gpg`.
- Acesso à StayCloud (ou outro provedor), à Cloudflare (DNS) e ao GitHub.

Abrir um arquivo cifrado (pede a senha), em PowerShell:

```powershell
& "$env:ProgramFiles\Git\usr\bin\gpg.exe" -o env-aberto.txt -d env-DATA.gpg
```

O arquivo aberto tem todas as chaves: apague-o assim que terminar.

## 1. Servidor novo
Ubuntu **24.04** (não 26.04), pelo menos 4 núcleos, 8 GB de memória e 100 GB de disco, com 4 GB de swap. Entrada por SSH só com chave. No PC, aponte o nome `alxclips-vps` do `~/.ssh/config` para o endereço novo.

## 2. Programas
Versões em uso em 30/11/2026:

| Programa | Versão | Como |
|---|---|---|
| Docker CE e Compose | 29 / v5 | repositório oficial do Docker; depois `apt-mark hold docker-ce docker-ce-cli docker-compose-plugin containerd.io docker-buildx-plugin` |
| Node.js | 26 | pacote oficial do nodejs.org em `/usr/local` |
| pnpm | 11.7 | `npm install -g pnpm@11.7.0` |
| ffmpeg, python3-venv, ufw | do Ubuntu | `apt-get install ffmpeg python3-venv ufw` |
| streamlink | 8.6 | `python3 -m venv /opt/streamlink`, `/opt/streamlink/bin/pip install streamlink`, link em `/usr/local/bin/streamlink` |
| Caddy | 2.6 | o `publicar.sh` instala |

Firewall: `ufw allow 22/tcp`, depois `ufw enable` (o `publicar.sh` abre 80 e 443).

Depois de copiar o código (passo 3), ligue o bloqueio de robôs no SSH: `sh /opt/alxclips/scripts/vps/bloquear-robos.sh`.

## 3. Código, configuração e editor (do PC, no Git Bash, na pasta do projeto)

```sh
git -c core.autocrlf=false archive HEAD | ssh alxclips-vps "mkdir -p /opt/alxclips && tar -x -C /opt/alxclips"
scp env-aberto.txt alxclips-vps:/opt/alxclips/.env
node scripts/build-openreel.mjs
tar -C apps/web/public -cz editor | ssh alxclips-vps "tar -xz -C /opt/alxclips/apps/web/public"
```

Apague o `env-aberto.txt` do PC.

## 4. Vozes e transcrição (no servidor)
- Voz IA: siga `tools/tts/README.md` com os caminhos do Linux (`tools/tts/venv/bin/pip`), baixando as vozes para `tools/tts/models`.
- Transcrição (só se o `.env` tiver `WHISPER_ENABLED=true`): ambiente em `tools/whisper/venv` conforme `tools/whisper`. Sem pressa: dá para pôr `false` e ligar depois.

## 5. Banco (no servidor)

```sh
cd /opt/alxclips
export COMPOSE_FILE=docker-compose.yml:docker-compose.vps.yml
docker compose up -d --wait
```

Do PC, envie a cópia: `scp alx-DATA.dump alxclips-vps:/root/volta.dump`. No servidor, volte-a **antes** de instalar:

```sh
docker compose exec -T postgres pg_restore -U postgres -d alx --clean --if-exists --no-owner < /root/volta.dump
rm /root/volta.dump
```

## 6. Endereço e instalação
1. Na Cloudflare, aponte `alxclips.online` e `www` para o endereço novo, em **somente DNS**.
2. No servidor: `sh /opt/alxclips/scripts/vps/publicar.sh alxclips.online` (instala, migra o banco, agenda a cópia e o vigia, liga o HTTPS).

## 7. Vídeos que não voltaram
O banco ainda lista arquivos que não existem mais. Marque-os como apagados (no servidor):

```sh
docker compose exec -T postgres psql -U postgres -d alx -c "UPDATE assets SET expires_at = now() WHERE deleted_at IS NULL; UPDATE exports SET expires_at = now() WHERE deleted_at IS NULL; UPDATE moments SET deleted_at = now() WHERE deleted_at IS NULL; UPDATE projects SET deleted_at = now() WHERE deleted_at IS NULL;"
```

## 8. Conferir
- `systemctl is-active alx-web alx-worker alx-realtime caddy` e a tela **Admin → Saúde**.
- Entrar com a sua conta, abrir Monitores, gerar uma voz curta.
- Mercado Pago: em Admin → Usuários, quem assina continua "assinatura ativa" (o worker consulta sozinho).
- `NODE_ENV=production` e `--teste` no vigia (comando no topo de `scripts/vps/agendar-vigia.sh`).
- No PC, rode `configurar-backup.cmd` para provar que o backup do servidor novo baixa.

Este guia foi escrito a partir da configuração real, mas **nunca foi ensaiado num servidor novo**.
