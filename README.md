# ALXclips

Cole o link de uma live da Twitch e a IA entrega **cortes prontos, com nota e motivo**. Você só aprova, ajusta o começo e o fim, edita se quiser e exporta o MP4.

> Projeto em **beta local**: roda no seu computador, sem VPS e sem pagamento real. Interface e mensagens em português do Brasil.

## Como funciona

1. **Monitores:** você cola o link de uma live. O sistema acompanha o chat e o áudio em tempo real e guarda um buffer curto do vídeo.
2. **Detecção:** marca o momento por **pico de chat** (inclui risadas), por **pico de volume** ou os dois. Também dá para pedir um corte na hora com **Cortar agora**.
3. **Cortes:** cada momento vira um corte numa aba de revisão, com pontuação, motivo, prévia do vídeo e uma faixa para ajustar início e fim (até 5 s para cada lado). Atalhos: `A` aprova, `D` descarta, `J`/`K` navegam, `Espaço` reproduz, `← →` pulam 5 s.
4. **Editor:** abre o corte numa linha do tempo editável ([OpenReel](https://github.com/Augani/openreel-video), MIT, num iframe) com histórico de versões.
5. **Exportar:** renderiza o MP4 em 9:16 ou 16:9 com FFmpeg, cobrando créditos de forma idempotente.
6. **Créditos e admin:** créditos lançados à mão no beta, extrato do usuário e painel de admin com custos, margem, jobs, monitores ao vivo e limites.

Regras do produto: **sem APIs de IA pagas**, todo custo gera um registro em `cost_events`, e o **JSON do projeto** é a única fonte de verdade da edição.

## Stack

| Parte | Tecnologia |
| --- | --- |
| Site | Next.js (App Router), React, TypeScript estrito, Tailwind v4 |
| Worker | Node + TypeScript: supervisor de monitores, gravador, cortador, render, limites de custo |
| Tempo real | WebSocket (cortes novos aparecem sem recarregar) |
| Dados | PostgreSQL, Redis (fila BullMQ), S3 local (RustFS) |
| Vídeo | FFmpeg/ffprobe e streamlink |
| Testes | Vitest (cerca de 480 testes) |

Monorepo pnpm: `apps/{web,worker,realtime}` e `packages/{admin,costs,credits,db,exports,fake-live,openreel-adapter,project,render,scoring,storage,twitch}`.

## Rodando no seu PC

Precisa de **Docker Desktop, Node, pnpm, FFmpeg** e do **streamlink** (no Windows: `winget install streamlink`).

```powershell
pnpm install
node scripts/build-openreel.mjs   # baixa e compila o editor (2 a 5 min na primeira vez)
copy .env.example .env            # e preencha (veja abaixo)
pnpm db:up
pnpm db:migrate
```

No `.env`: crie um aplicativo em https://dev.twitch.tv/console (tipo **Confidencial**), use a URL de redirecionamento `http://localhost:3000/api/auth/callback`, preencha `TWITCH_CLIENT_ID` e `TWITCH_CLIENT_SECRET`, gere `TOKEN_ENC_KEY` e `SESSION_SECRET` com o comando indicado no `.env.example` e ponha o seu ID da Twitch em `ADMIN_TWITCH_IDS` para virar administrador. O `.env` nunca vai para o Git.

Depois, em três terminais:

```powershell
pnpm worker                   # monitores, cortes, render
pnpm realtime                 # tempo real (porta 3001)
pnpm --filter @alx/web dev    # o site em http://localhost:3000
```

Entre com a Twitch, cole um link em **Monitores** e acompanhe em **Cortes**. Os créditos do beta são lançados em **Admin → Usuários e créditos**.

### Sem uma live de verdade

- `pnpm e2e:full` sobe uma Twitch falsa e roda o caminho inteiro (monitor, corte, aprovação, edição, exportação, download, créditos e custos). Feche o `next dev` antes.
- `pnpm seed:dev` cria um usuário e um projeto de exemplo; depois, `pnpm exec tsx --env-file=.env scripts/seed-cortes.ts` cria cortes de teste.

### Verificação

```powershell
pnpm typecheck
pnpm test
```

## Documentação

- [PRD](docs/PRD.md) e [arquitetura](docs/arquitetura.md)
- [Como rodar a Fase 1](docs/fase-1-como-usar.md) e [resultado e pendências](docs/fase-1-resultado.md)
- [Custos e painel admin](docs/custos-e-admin.md) e [riscos e roadmap](docs/riscos-e-roadmap.md)
- Protótipo visual em [`Design/`](Design) e prompt do front-end em [`PROMPT-claude-code.md`](PROMPT-claude-code.md)
- Regras para quem edita com o Claude Code: [`CLAUDE.md`](CLAUDE.md)

## Estado

Funciona com a Twitch real: login, chat, vídeo, cortes por chat e por volume. Ainda **não validado em campo**: o clipe oficial do canal próprio (modo A), consumo de CPU e rede por monitor e a taxa de aprovação dos cortes. A tela **Planos** é fictícia (sem cobrança). Remoção de conteúdo sob pedido e a hospedagem em VPS ficaram para depois.

## Licença

Ainda não definida.
