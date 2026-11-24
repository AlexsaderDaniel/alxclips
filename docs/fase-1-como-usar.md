# Fase 1: como rodar tudo no seu PC

Tudo local: nada de VPS, domínio ou serviço pago. Precisa de Docker Desktop, Node, pnpm e ffmpeg (já instalados).

## 1. Uma vez só

1. **Twitch:** no console de desenvolvedor (https://dev.twitch.tv/console), no aplicativo que você já registrou na Fase 0, **adicione uma segunda URL de redirecionamento**: `http://localhost:3000/api/auth/callback` (a da Fase 0, `http://localhost:3939/callback`, continua valendo).
2. **`.env`** (na raiz; copie de `.env.example` se não existir): preencha `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET`, gere `TOKEN_ENC_KEY` e `SESSION_SECRET` (comando no próprio `.env.example`) e ponha o **seu id da Twitch** em `ADMIN_TWITCH_IDS` para virar administrador no primeiro login.
3. Dependências e editor:
   ```powershell
   pnpm install
   node scripts/build-openreel.mjs
   ```
   O segundo comando baixa o OpenReel no commit fixado, aplica a nossa ponte e compila o editor (uns 2 a 5 minutos na primeira vez; resultado em `apps/web/public/editor`).
4. Docker e banco:
   ```powershell
   pnpm db:up
   pnpm db:migrate
   ```
5. **Modo B (vídeo do buffer)** precisa do `streamlink` instalado: `pip install streamlink`. Sem ele o monitor funciona, mas não corta vídeo (veja `docs/verificacoes-captura.md`).

## 2. Para usar

Em três terminais:

```powershell
pnpm worker      # supervisor de monitores, gravador, cortador, render e limites de custo
pnpm realtime    # cortes novos aparecendo na tela sem recarregar (porta 3001)
pnpm --filter @alx/web dev    # o site em http://localhost:3000
```

Abra http://localhost:3000, entre com a Twitch, cole o link de uma live em **Monitores**, e acompanhe em **Cortes**. Aprove, abra no editor, exporte. Para ser administrador, o seu id precisa estar em `ADMIN_TWITCH_IDS` antes do login; o painel fica em `/admin`.

Créditos no beta são lançados à mão: **Admin > Usuários e créditos**.

## 3. Sem uma live de verdade

- `pnpm e2e:full` sobe uma **Twitch falsa** (login, API, chat com um pico de risada e um vídeo gerado) e roda o caminho inteiro sozinho: monitor, corte, aprovação, edição, exportação, download, créditos e custos. Leva alguns minutos e usa um banco à parte (`alx_e2e`). Feche o servidor de desenvolvimento antes (o Next só deixa um por pasta).
- `pnpm seed:dev` cria um usuário, um vídeo e um projeto para abrir direto no editor; imprime o cookie de sessão.

## 4. Medir o beta

`pnpm report:costs [dias]` mostra as cinco métricas do PRD, custo por provedor e margem por cliente.

## O que ainda não foi testado com a Twitch de verdade

Login real, chat real, `streamlink` real e o clipe oficial do modo A. A Twitch falsa cobre o formato dos dados, não o comportamento da plataforma. Veja `docs/fase-1-resultado.md`.
