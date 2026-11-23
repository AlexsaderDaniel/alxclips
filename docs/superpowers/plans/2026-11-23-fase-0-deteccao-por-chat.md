# Fase 0 — Validar a detecção por chat: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Medir, em lives reais, quantos cortes sugeridos por pico de chat um clipador aprovaria, sem capturar nenhum vídeo.

**Architecture:** Um CLI Node conecta ao chat da Twitch (EventSub por websocket, token do próprio usuário), agrega o chat em janelas de 5 s (sem guardar texto), pontua cada janela contra a linha de base móvel do canal e funde janelas acima do limite em momentos. A revisão é feita abrindo o VOD no horário do pico; os vereditos voltam por CSV e viram a taxa de aprovação.

**Tech Stack:** Node 26.13.1, pnpm 11.7.0, TypeScript, vitest, `pg`, `ws`, PostgreSQL 17 (Docker local).

**Spec:** `docs/superpowers/specs/2026-11-23-alxclips-design.md` (§3 fatos da Twitch, §6 banco, §8 Fase 0). Schema do banco: `docs/schema-banco.sql`.

## Pré-requisitos do usuário (não são tarefas de código)

- Registrar um aplicativo em dev.twitch.tv (Client ID e Client Secret) com redirect `http://localhost:3939/callback`. Necessário a partir da Tarefa 3.
- Ter `pnpm` 11.7.0: `npm install -g pnpm@11.7.0`.
- Definir 2 a 3 canais para o teste de campo e quem os avalia (Tarefa 11). **Ainda em aberto; só bloqueia a Tarefa 11.**
- Orçamento e VPS **não bloqueiam a Fase 0**: ela roda no PC do usuário, sem nuvem e sem nenhuma API paga. A observação de uma live inteira exige o PC ligado e conectado até o fim dela.

## Global Constraints

- Stack: Next.js, React, TypeScript, Node, PostgreSQL, Redis, S3, FFmpeg (a Fase 0 usa só Node, TypeScript e PostgreSQL).
- Chat bruto não é guardado, só janelas agregadas (`chat_windows`). Nenhum texto de mensagem vai ao banco nem a log.
- Tokens da Twitch cifrados antes de gravar; chaves só no servidor.
- Tempos em milissegundos inteiros; custos em micro-USD (a Fase 0 não tem chamada paga, então nenhum `cost_events`).
- Texto de interface e mensagens do CLI em pt-BR.
- Metas: a Fase 0 passa quando a taxa de aprovação atinge **50%** (sugestão do PRD) com pelo menos 20 momentos decididos.

## Review Focus

1. Live termina ou o canal fica offline no meio da observação: o CLI descarrega a última janela e fecha o monitor como `stopped` (Tarefa 9).
2. Token expira durante a observação: renova e continua sem perder eventos (Tarefa 8).
3. Raid ou hype train com chat alto e sustentado: gera um momento por intervalo mínimo, não dezenas (Tarefa 7).
4. Mensagens com emoji, vazias, muito longas ou caracteres combinados: não quebram a contagem (Tarefa 5).
5. Eventos duplicados ou repetidos após reconexão: contados uma vez (Tarefa 8).
6. Canal sem VOD (VOD desativado): o relatório marca "sem VOD" em vez de gerar link quebrado (Tarefa 10).

---

## Estrutura de arquivos

```
package.json, pnpm-workspace.yaml, tsconfig.base.json, vitest.workspace.ts, docker-compose.yml, .env.example, .gitignore
packages/db/        migrations/001_init.sql, 002_chat_only.sql · src/{pool.ts, migrate.ts, secrets.ts}
packages/twitch/    src/{oauth.ts, helix.ts, eventsub.ts}
packages/scoring/   src/{types.ts, laugh.ts, aggregator.ts, score.ts, detector.ts}
apps/worker/        src/phase0/{cli.ts, watch.ts, report.ts, verdicts.ts}
docs/verificacoes-twitch.md, docs/fase-0-resultado.md
```

Cada pacote é `@alx/<nome>` e tem seus próprios testes em `test/`.

---

### Task 1: Workspace, banco local e migrações

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `vitest.workspace.ts`, `docker-compose.yml`, `.env.example`, `.gitignore`
- Create: `packages/db/package.json`, `packages/db/migrations/001_init.sql`, `packages/db/migrations/002_chat_only.sql`
- Create: `packages/db/src/pool.ts`, `packages/db/src/migrate.ts`
- Test: `packages/db/test/migrate.test.ts`
- Modify: `docs/schema-banco.sql` (cabeçalho: "snapshot da migração 001; a fonte é `packages/db/migrations`")

**Interfaces:**
- Produces: `createPool(url?: string): pg.Pool` (padrão `process.env.DATABASE_URL`); `migrate(pool: pg.Pool): Promise<string[]>` devolve os nomes aplicados nesta chamada; tabela `schema_migrations(name text primary key, applied_at timestamptz)`.

- [ ] **Step 1: Inicializar o repositório.** `git init` na raiz; `.gitignore` com `node_modules`, `dist`, `.env`, `*.csv`; `package.json` raiz com `"packageManager": "pnpm@11.7.0"`, `"type": "module"`, scripts `test`, `db:up` (`docker compose up -d postgres`), `db:migrate`. `docker-compose.yml` com `postgres:17` na porta **5433**, banco `alx`, senha de desenvolvimento em `.env.example` (`DATABASE_URL=postgres://postgres:dev@localhost:5433/alx`).
- [ ] **Step 2: Escrever o teste que falha** em `migrate.test.ts`: banco de teste `alx_test` recriado antes (`DROP SCHEMA public CASCADE; CREATE SCHEMA public`); `await migrate(pool)` depois `SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'` é `23` (22 do schema + `schema_migrations`); segunda chamada de `migrate` devolve `[]`; inserir `moments` com `source='chat_only'` não lança.
- [ ] **Step 3: Rodar e ver falhar:** `pnpm db:up && pnpm --filter @alx/db test`. Esperado: FAIL (`migrate` não existe).
- [ ] **Step 4: Implementar.** `001_init.sql` é cópia de `docs/schema-banco.sql`. `002_chat_only.sql` faz `ALTER TABLE moments DROP CONSTRAINT moments_source_check, ADD CONSTRAINT moments_source_check CHECK (source IN ('buffer','official_clip','chat_only'))` e o mesmo para `monitors.capture_mode` (`monitors_capture_mode_check`). `migrate` aplica os arquivos em ordem alfabética, cada um em transação, registrando em `schema_migrations`.
- [ ] **Step 5: Rodar e ver passar** o mesmo comando. Esperado: PASS. **Commit:** `git add . && git commit -m "chore: workspace, docker-compose e migrações do banco"`.

**Pronto quando:** `pnpm db:up && pnpm db:migrate` cria as 22 tabelas num banco limpo e o teste passa.

---

### Task 2: Verificar limites da Twitch (documentação oficial)

**Files:**
- Create: `docs/verificacoes-twitch.md`

**Interfaces:**
- Produces: documento que as Tarefas 3, 4 e 8 consomem, com os valores exatos abaixo, cada um com URL da fonte e data.

- [ ] **Step 1: Pesquisar na documentação oficial (dev.twitch.tv)** e registrar, cada item com link e data: (a) URL do websocket do EventSub e os tipos de mensagem (`session_welcome`, `session_keepalive`, `notification`, `session_reconnect`, `revocation`) e o campo do timeout de keepalive; (b) se as assinaturas se mantêm após `session_reconnect`; (c) limites de conexões websocket por cliente/usuário e de assinaturas por conexão, e o "custo" de uma assinatura `channel.chat.message`; (d) rate limit do Create Clip e o limite geral da API (Helix); (e) endpoints e parâmetros de `Get Users`, `Get Streams`, `Get Videos` (type `archive`); (f) URL e corpo de `POST /oauth2/token` para renovar token e a vida útil do token de usuário; (g) o que acontece com chat de canal em modo só-emotes, só-assinantes ou seguidores para quem lê.
- [ ] **Step 2: Marcar `NÃO ENCONTRADO`** onde a documentação não disser. Nada de valor inventado.
- [ ] **Step 3: Revisar** que cada linha tem fonte. **Commit:** `git add docs/verificacoes-twitch.md && git commit -m "docs: verificações dos limites e endpoints da Twitch"`.

**Pronto quando:** as sete perguntas têm resposta com fonte ou `NÃO ENCONTRADO` explícito; o design (§3) é atualizado com as linhas que eram "não verificadas".

---

### Task 3: Segredos e login OAuth da Twitch

**Files:**
- Create: `packages/db/src/secrets.ts`, `packages/twitch/package.json`, `packages/twitch/src/oauth.ts`
- Test: `packages/db/test/secrets.test.ts`, `packages/twitch/test/oauth.test.ts`

**Interfaces:**
- Consumes: URLs do `docs/verificacoes-twitch.md` (Tarefa 2), `createPool` (Tarefa 1).
- Produces:
  - `encryptToken(plain: string, keyHex: string): Buffer` / `decryptToken(blob: Buffer, keyHex: string): string` (AES-256-GCM; chave de 32 bytes em hex; `iv` aleatório de 12 bytes e `tag` de 16 prefixados ao blob).
  - `buildAuthUrl(o: { clientId: string; redirectUri: string; scopes: string[]; state: string }): string`
  - `exchangeCode(o: { clientId; clientSecret; redirectUri; code }, fetchFn?: typeof fetch): Promise<TokenSet>`
  - `refreshToken(o: { clientId; clientSecret; refreshToken }, fetchFn?): Promise<TokenSet>`
  - `type TokenSet = { accessToken: string; refreshToken: string; expiresAt: number /* epoch ms */; scopes: string[] }`

- [ ] **Step 1: Testes que falham.** `secrets.test.ts`: `decryptToken(encryptToken("abc", K), K) === "abc"`; dois `encryptToken("abc", K)` seguidos são diferentes; blob adulterado (um byte trocado) lança; chave de tamanho errado lança. `oauth.test.ts` com `fetchFn` falso: `buildAuthUrl` contém `response_type=code`, `scope=user%3Aread%3Achat` e o `state`; `exchangeCode` envia `POST` com `grant_type=authorization_code` e devolve `expiresAt = agora + expires_in*1000` (relógio injetado); resposta 400 lança erro com o status; `refreshToken` envia `grant_type=refresh_token`.
- [ ] **Step 2: Rodar e ver falhar.** `pnpm test`. Esperado: FAIL.
- [ ] **Step 3: Implementar** os dois arquivos com `node:crypto` e `fetch` nativo; nenhum segredo em log.
- [ ] **Step 4: Rodar e ver passar.**
- [ ] **Step 5: Comando `login` do CLI** (`apps/worker/src/phase0/cli.ts`, subcomando `login`): sobe servidor em `localhost:3939`, abre a URL de autorização com escopo `user:read:chat`, valida `state` no retorno, troca o código, descobre o `user_id` (Helix Get Users sem login) e grava em `users` (`twitch_user_id`, `plan_id='beta'`) e `twitch_connections` com tokens cifrados por `TOKEN_ENC_KEY`. Verificação manual: rodar `pnpm phase0 login`, autorizar, e `SELECT scopes FROM twitch_connections` mostra `{user:read:chat}`. **Commit:** `git commit -am "feat: segredos cifrados e login OAuth da Twitch"`.

**Pronto quando:** os testes passam e o login manual grava a conexão com tokens que não aparecem em texto claro no banco.

---

### Task 4: Cliente Helix mínimo

**Files:**
- Create: `packages/twitch/src/helix.ts`
- Test: `packages/twitch/test/helix.test.ts`

**Interfaces:**
- Consumes: `refreshToken` (Tarefa 3).
- Produces:
  - `createHelix(o: { clientId: string; getToken: () => Promise<string>; baseUrl?: string; fetchFn?: typeof fetch }): Helix`
  - `Helix.getUserByLogin(login: string): Promise<{ id: string; login: string } | null>`
  - `Helix.getStream(userId: string): Promise<{ id: string; startedAt: number } | null>` (`null` = offline)
  - `Helix.getLatestArchive(userId: string): Promise<{ id: string; createdAt: number } | null>`
  - Em 401: chama `getToken()` de novo uma vez e repete; segundo 401 lança `HelixAuthError`.

- [ ] **Step 1: Testes que falham** com `fetchFn` falso: `getUserByLogin("Canal_X")` consulta com `login=canal_x` (minúsculo) e devolve `null` quando `data` vem vazio; `getStream` devolve `null` com `data: []` e `startedAt` em epoch ms quando online; `getLatestArchive` consulta `type=archive&first=1`; 401 seguido de 200 devolve o resultado e chamou `getToken` duas vezes; dois 401 lançam `HelixAuthError`; 429 lança `HelixRateLimitError` com `retryAfterMs` vindo do cabeçalho de reset (nome do cabeçalho conforme Tarefa 2).
- [ ] **Step 2: Rodar e ver falhar.** **Step 3: Implementar.** **Step 4: Rodar e ver passar.**
- [ ] **Step 5: Commit:** `git commit -am "feat: cliente Helix mínimo (users, streams, videos)"`.

**Pronto quando:** os testes passam sem rede real.

---

### Task 5: Agregador de chat e detecção de risada

**Files:**
- Create: `packages/scoring/package.json`, `packages/scoring/src/types.ts`, `packages/scoring/src/laugh.ts`, `packages/scoring/src/aggregator.ts`
- Test: `packages/scoring/test/laugh.test.ts`, `packages/scoring/test/aggregator.test.ts`

**Interfaces:**
- Produces (`types.ts`):
  - `type ChatEvent = { ts: number; chatterId: string; text: string; emoteCount: number }`
  - `type ChatWindow = { windowStart: number; windowMs: number; msgs: number; uniqueChatters: number; emoteMsgs: number; laughMsgs: number }`
- Produces: `isLaugh(text: string): boolean`; `class ChatAggregator { constructor(windowMs = 5000); push(e: ChatEvent): ChatWindow[]; flush(now: number): ChatWindow[] }`. `push` devolve as janelas **fechadas** pelo novo evento, inclusive janelas vazias de lacunas; `flush(now)` fecha as janelas com fim ≤ `now`.

- [ ] **Step 1: Testes que falham.** `laugh.test.ts`: verdadeiros: `"kkk"`, `"kkkkkkk"`, `"rsrsrs"`, `"hahaha"`, `"ahahah"`, `"KEKW"`, `"LUL"`, `"omegalul"`, `"😂😂"`, `"🤣"`; falsos: `"kk"`, `"k"`, `"Okay"`, `"rs"`, `""`, `"parabéns"`; texto de 10 000 caracteres e `"éé"` (combinante) não lançam. `aggregator.test.ts`: cinco eventos de 3 chatters entre `t=0` e `t=4999`, depois um em `t=5000` → `push` devolve uma janela `{windowStart:0, msgs:5, uniqueChatters:3, ...}`; evento em `t=17000` depois da janela 0 fechar devolve janelas `5000` e `10000` com `msgs:0`; `emoteMsgs` conta mensagens com `emoteCount>0`; `flush(9999)` não fecha a janela 5000, `flush(10000)` fecha.
- [ ] **Step 2: Rodar e ver falhar.** **Step 3: Implementar:** `windowStart = Math.floor(ts/windowMs)*windowMs`; `isLaugh` por expressão regular sem estado (flag `iu`, sem `g`); eventos fora de ordem com `ts` anterior à janela corrente são ignorados e contados em `dropped` (propriedade pública). **Step 4: Rodar e ver passar.**
- [ ] **Step 5: Commit:** `git commit -am "feat(scoring): agregador de chat em janelas e detecção de risada"`.

**Pronto quando:** os testes passam, incluindo as entradas hostis do item 4 do Review Focus.

---

### Task 6: Pontuação de janela

**Files:**
- Create: `packages/scoring/src/score.ts`
- Test: `packages/scoring/test/score.test.ts`

**Interfaces:**
- Consumes: `ChatWindow` (Tarefa 5).
- Produces:
  - `type ScoringConfig = { baselineWindows: number; minMsgs: number; warmupWindows: number }` com padrão `{ baselineWindows: 60, minMsgs: 8, warmupWindows: 12 }`
  - `type ScoredWindow = { score: number; signals: { spikeRatio: number; laughRatio: number; emoteRatio: number; baseline: number } }`
  - `scoreWindow(history: ChatWindow[], current: ChatWindow, cfg?: ScoringConfig): ScoredWindow`
  - `thresholdFor(sensitivity: number): number` = `0.85 - 0.45 * clamp(sensitivity, 0, 1)`

Fórmula inicial (ponto de partida a calibrar na Tarefa 11): `baseline = max(mediana(msgs das últimas baselineWindows de history), 1)`; `spikeRatio = msgs/baseline`; `spikeNorm = clamp((spikeRatio-1)/3, 0, 1)`; `score = 0.6*spikeNorm + 0.25*min(laughRatio/0.5, 1) + 0.15*min(emoteRatio/0.5, 1)`; `score = 0` se `history.length < warmupWindows` ou `current.msgs < minMsgs`.

- [ ] **Step 1: Testes que falham** (helper `win(msgs, laugh=0, emote=0)`): chat plano (12 janelas com 2 msgs e janela atual com 2) → `score` 0; aquecimento (`history` de 11 janelas) → 0; janela com 14 msgs sobre linha de base 2, `laugh=7`, `emote=7` → `score >= 0.95`; mesma janela sem risada nem emote → `score` entre `0.55` e `0.65`; 7 msgs sobre linha de base 1 → 0 (abaixo de `minMsgs`); `thresholdFor(0.5)` é `0.625`, `thresholdFor(1.5)` é `0.4`, `thresholdFor(-1)` é `0.85`; canal totalmente silencioso (`history` só de `msgs:0`) com janela de 10 msgs → `baseline` é `1`, sem divisão por zero.
- [ ] **Step 2: Rodar e ver falhar.** **Step 3: Implementar** (mediana sem mutar `history`). **Step 4: Rodar e ver passar.**
- [ ] **Step 5: Commit:** `git commit -am "feat(scoring): pontuação por pico contra linha de base móvel"`.

**Pronto quando:** os testes passam.

---

### Task 7: Detector de momentos

**Files:**
- Create: `packages/scoring/src/detector.ts`
- Test: `packages/scoring/test/detector.test.ts`

**Interfaces:**
- Consumes: `ChatWindow`, `ScoredWindow`, `thresholdFor` (Tarefas 5–6).
- Produces:
  - `type DetectorProfile = { sensitivity: number; minDurationMs: number; maxDurationMs: number; padBeforeMs: number; padAfterMs: number; minGapMs: number }`
  - `type DetectedMoment = { startTs: number; endTs: number; peakTs: number; score: number; reason: 'chat_spike' | 'laughter'; signals: ScoredWindow['signals'] }`
  - `class MomentDetector { constructor(p: DetectorProfile); push(w: ChatWindow, s: ScoredWindow): DetectedMoment[]; flush(): DetectedMoment[] }` — `push` devolve momentos **encerrados** (a primeira janela abaixo do limite depois de uma sequência acima); `flush` encerra o aberto.
- Regras: janelas consecutivas com `score >= thresholdFor(sensitivity)` formam um momento; `peakTs` é o início da janela de maior `score`; `startTs = primeira janela - padBeforeMs`, `endTs = última janela + windowMs + padAfterMs`; duração menor que `minDurationMs` estende o fim; maior que `maxDurationMs` recorta mantendo o pico (2/3 antes, 1/3 depois); `reason = 'laughter'` se `laughRatio >= 0.4` no pico, senão `'chat_spike'`; um momento cujo pico fica a menos de `minGapMs` do pico do anterior funde no anterior (mantém o pico de maior `score`).

- [ ] **Step 1: Testes que falham** (perfil padrão `{sensitivity:0.5, minDurationMs:15000, maxDurationMs:60000, padBeforeMs:12000, padAfterMs:8000, minGapMs:60000}`): três janelas seguidas acima do limite, depois uma abaixo → exatamente 1 momento com `startTs = primeira - 12000`, `endTs >= última + 5000 + 8000`, `peakTs` entre a primeira e a última janela; duração sempre entre `minDurationMs` e `maxDurationMs` e contém `peakTs`; dois picos com 30 s de distância → 1 momento com o `peakTs` da janela de maior `score`; **200 s de chat alto contínuo** (40 janelas acima do limite) → no máximo 4 momentos e, para cada par consecutivo, `peakTs` diferente em `>= 60000`; `flush()` com momento aberto devolve esse momento; nada acima do limite → `[]`; `laughRatio` 0.5 no pico → `reason 'laughter'`.
- [ ] **Step 2: Rodar e ver falhar.** **Step 3: Implementar** a máquina de estados. **Step 4: Rodar e ver passar.**
- [ ] **Step 5: Commit:** `git commit -am "feat(scoring): detector de momentos com fusão e intervalo mínimo"`.

**Pronto quando:** os testes passam, incluindo o item 3 do Review Focus (raid/hype).

---

### Task 8: Cliente de chat EventSub (websocket)

**Files:**
- Create: `packages/twitch/src/eventsub.ts`
- Test: `packages/twitch/test/eventsub.test.ts` (servidor `ws` falso e Helix falso)

**Interfaces:**
- Consumes: URL, tipos de mensagem, regra de `session_reconnect` e keepalive de `docs/verificacoes-twitch.md` (Tarefa 2).
- Produces:
  - `type ChatMessage = { ts: number; messageId: string; chatterId: string; text: string; emoteCount: number }`
  - `connectChat(o: { broadcasterId: string; userId: string; clientId: string; getToken: () => Promise<string>; wsUrl?: string; helixBase?: string; fetchFn?: typeof fetch; onMessage: (m: ChatMessage) => void; onStatus: (s: 'connecting'|'subscribed'|'reconnecting'|'closed', info?: string) => void }): { close(): void }`

- [ ] **Step 1: Testes que falham.** Após `session_welcome` (id `S1`) o cliente faz `POST {helixBase}/eventsub/subscriptions` com corpo `{type:'channel.chat.message', version:'1', condition:{broadcaster_user_id, user_id}, transport:{method:'websocket', session_id:'S1'}}` e cabeçalhos `Authorization: Bearer <token>` e `Client-Id`; `onStatus('subscribed')` depois; uma `notification` vira `onMessage` com `chatterId`, `text = event.message.text`, `emoteCount =` fragmentos `type:'emote'` e `ts = Date.parse(metadata.message_timestamp)`; a **mesma `message_id` duas vezes** chama `onMessage` uma vez (memória das últimas 1000 ids); `session_reconnect` abre a nova URL, não reenvia assinatura se a Tarefa 2 disse que ela é mantida e continua entregando; sem nenhuma mensagem por `keepalive_timeout_seconds + 5` s (relógio falso) reconecta do zero e reassina; assinatura que responde 401 chama `getToken()` de novo e repete uma vez (item 2 do Review Focus); `close()` fecha o socket e não reconecta; backoff de reconexão 1 s, 2 s, 4 s, no máximo 30 s.
- [ ] **Step 2: Rodar e ver falhar.** **Step 3: Implementar** com o pacote `ws`. Texto de mensagem nunca vai a log. **Step 4: Rodar e ver passar.**
- [ ] **Step 5: Commit:** `git commit -am "feat(twitch): cliente de chat EventSub com reconexão e deduplicação"`.

**Pronto quando:** os testes passam; um teste manual curto (`pnpm phase0 login` feito) conecta a um canal ao vivo qualquer e imprime a contagem de mensagens por 30 s.

---

### Task 9: Comando `phase0 watch`

**Files:**
- Create: `apps/worker/package.json`, `apps/worker/src/phase0/watch.ts`
- Modify: `apps/worker/src/phase0/cli.ts` (subcomando `watch <canal> [--perfil nome]`)
- Test: `apps/worker/test/watch.test.ts` (Postgres de teste; Helix, `connectChat` e relógio falsos)

**Interfaces:**
- Consumes: `ChatAggregator`, `scoreWindow`, `thresholdFor`, `MomentDetector` (Tarefas 5–7), `connectChat` (Tarefa 8), `Helix` (Tarefa 4), `createPool` (Tarefa 1).
- Produces: `runWatch(o: { pool; userId: string; channelLogin: string; profile?: Partial<DetectorProfile>; deps: { helix: Helix; connectChat: typeof connectChat; now: () => number; sleep: (ms:number)=>Promise<void> } }): Promise<{ status: 'offline' | 'stopped'; monitorId?: string; windows: number; moments: number }>`

Comportamento: resolve o canal (`getUserByLogin`; inexistente → erro claro em pt-BR); `getStream` `null` → devolve `{status:'offline'}` sem criar monitor; cria `monitors` com `capture_mode='chat_only'`, `status='running'` e perfil padrão do usuário (`cut_profiles`, criado se faltar); a cada janela fechada: grava `chat_windows` (com `score`), alimenta o detector e grava cada momento devolvido em `moments` (`source='chat_only'`, `state='pending'`, `signals` do pico); a cada 60 s consulta `getStream`; dois `null` seguidos encerram: `flush` do agregador e do detector, `monitors.status='stopped'`, `stopped_at`.

- [ ] **Step 1: Testes que falham.** Cenário de 20 minutos de chat sintético com relógio falso (chat plano de 2 msgs/janela e um pico de 14 msgs/janela com risada por 3 janelas): `moments >= 1`, `windows` coincide com as linhas de `chat_windows`, nenhuma coluna de `chat_windows` ou `moments` contém o texto das mensagens de teste; canal offline → `{status:'offline'}` e zero linhas em `monitors`; fim da live (dois `getStream` nulos) → `status:'stopped'`, última janela gravada (item 1 do Review Focus) e `monitors.status='stopped'`; canal inexistente rejeita com mensagem contendo "não encontrado".
- [ ] **Step 2: Rodar e ver falhar.** **Step 3: Implementar** `runWatch` e o subcomando (que lê token de `twitch_connections` e decifra com `TOKEN_ENC_KEY`, renovando via `refreshToken` quando `expires_at` estiver a menos de 5 min). **Step 4: Rodar e ver passar.**
- [ ] **Step 5: Commit:** `git commit -am "feat(worker): phase0 watch grava janelas e momentos por chat"`.

**Pronto quando:** os testes passam e, com o login feito, `pnpm phase0 watch <canal ao vivo>` por 10 min grava linhas em `chat_windows` e imprime um resumo.

---

### Task 10: Relatório de revisão, vereditos e taxa de aprovação

**Files:**
- Create: `apps/worker/src/phase0/report.ts`, `apps/worker/src/phase0/verdicts.ts`
- Modify: `apps/worker/src/phase0/cli.ts` (subcomandos `report <monitorId>`, `verdicts <arquivo.csv>`, `stats <monitorId...>`)
- Test: `apps/worker/test/report.test.ts`, `apps/worker/test/verdicts.test.ts`

**Interfaces:**
- Consumes: `Helix.getLatestArchive` (Tarefa 4), tabelas `moments`, `moment_feedback`.
- Produces:
  - `buildVodLink(videoId: string, offsetSec: number): string` → `https://www.twitch.tv/videos/<id>?t=<h>h<m>m<s>s`; `offsetSec < 0` vira `0`.
  - `buildReport(pool, helix, monitorId: string): Promise<{ csvPath: string; rows: ReportRow[] }>`, com `type ReportRow = { momentId: string; link: string | null; score: number; reason: string; note?: 'sem VOD' }`. O offset é `peakTs - video.createdAt`; sem arquivo (VOD desativado ou ainda não gerado) → `link: null, note: 'sem VOD'` (item 6 do Review Focus). CSV com colunas `momentId,link,score,reason,veredito` (última vazia).
  - `importVerdicts(pool, userId: string, csvPath: string): Promise<{ imported: number }>`: `veredito` aceita `s` ou `n` (sim/não, qualquer caixa); outro valor não vazio lança erro com o número da linha; reimportar o mesmo arquivo não duplica `moment_feedback` (apaga o do mesmo `moment_id`+`user_id` na mesma transação) e atualiza `moments.state` e `decided_at`.
  - `approvalRate(pool, monitorIds: string[]): Promise<{ approved: number; discarded: number; rate: number | null }>`; `rate = approved/(approved+discarded)`, indecisos fora, `null` se não houver decididos.

- [ ] **Step 1: Testes que falham.** `buildVodLink("123", 3725)` é `"https://www.twitch.tv/videos/123?t=1h2m5s"`; `buildVodLink("123", -4)` termina em `?t=0h0m0s`; relatório com Helix falso devolvendo `{id:"123", createdAt: T0}` e momento com pico em `T0 + 3725000` gera o link acima; Helix devolvendo `null` gera `note:'sem VOD'` e `link:null`; verdicts com `"S"`, `"n"` e `""` importa 2 e deixa 1 pendente; valor `"talvez"` na linha 3 lança erro contendo `"linha 3"`; reimportar não aumenta `count(*)` de `moment_feedback`; `approvalRate` com 3 aprovados, 1 descartado e 2 pendentes é `0.75`; sem decididos é `null`.
- [ ] **Step 2: Rodar e ver falhar.** **Step 3: Implementar.** **Step 4: Rodar e ver passar.**
- [ ] **Step 5: Commit:** `git commit -am "feat(worker): relatório com links de VOD, vereditos por CSV e taxa de aprovação"`.

**Pronto quando:** os testes passam e um relatório gerado de uma live de teste abre no navegador no minuto certo do VOD.

---

### Task 11: Teste de campo e decisão da Fase 0 (operacional) — ADIADA

> Decisão de 23/11/2026: o desenvolvimento segue sem esperar esta tarefa (MVP local, sem portões). Ela roda quando o usuário definir os canais e avaliadores; seu resultado calibra a pontuação, mas não bloqueia a Fase 1.

**Files:**
- Create: `docs/fase-0-resultado.md`

**Interfaces:**
- Consumes: todas as tarefas anteriores; canais e avaliadores definidos pelo usuário (pré-requisito).

- [ ] **Step 1: Observar.** Em cada um dos 2 a 3 canais, rodar `pnpm phase0 watch <canal>` durante uma live inteira (mínimo 2 h cada).
- [ ] **Step 2: Gerar relatórios** com `report <monitorId>` e entregar o CSV ao avaliador (clipador), que preenche `s` ou `n` por momento abrindo o link do VOD.
- [ ] **Step 3: Importar** com `verdicts` e calcular `stats` de todos os monitores.
- [ ] **Step 4: Registrar em `docs/fase-0-resultado.md`:** canais, horas observadas, momentos sugeridos, decididos, taxa de aprovação, momentos sem VOD e observações do avaliador sobre falsos positivos e momentos que o sistema perdeu.
- [ ] **Step 5: Decidir.** Taxa `>= 0.5` com `>= 20` decididos: Fase 0 passa e o plano da Fase 1 pode começar. Abaixo de 0.5: ajustar pesos e limiar em `score.ts`/`thresholdFor` (os testes das Tarefas 6–7 acompanham a mudança), observar de novo e repetir; registrar cada rodada. **Commit:** `git add docs && git commit -m "docs: resultado da Fase 0"`.

**Pronto quando:** `docs/fase-0-resultado.md` existe com a taxa medida e a decisão (passa / nova rodada).

---

## Autoverificação

- **Cobertura do spec (§8 Fase 0):** conexão por EventSub com token do usuário (T3, T8); `chat_windows` e pontuação (T5, T6, T9); revisão por link de VOD sem capturar vídeo (T10); primeira tarefa de verificar limites (T2); meta de 50% (T11).
- **Consistência de tipos:** `ChatEvent`/`ChatWindow` definidos na T5 e usados nas T6, T7, T9; `ChatMessage` (T8) é convertido para `ChatEvent` na T9 (`ts`, `chatterId`, `text`, `emoteCount`; `messageId` descartado); `Helix` da T4 usado em T9 e T10.
- **Fora do escopo desta fase:** captura de vídeo, créditos, custos, editor, painel (Fase 1).
