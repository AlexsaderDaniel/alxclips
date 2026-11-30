# Assinaturas com Mercado Pago: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a pessoa assina na aba Planos com cartão, e o plano é liberado, renovado e encerrado sozinho.

**Architecture:** pacote novo `@alx/billing` (cliente do Mercado Pago e regras), usado pelo site (assinar, cancelar, reembolsar) e pelo worker (consulta a cada minuto). O estado em `users` é sempre **recalculado** a partir das cobranças, nunca incrementado, então repetir uma consulta não muda nada.

**Tech Stack:** Node, TypeScript, Postgres, Next.js, Vitest, API REST do Mercado Pago (sem SDK no servidor), Card Payment Brick no navegador.

**Spec:** `docs/superpowers/specs/2026-11-30-assinaturas-mercado-pago-design.md`

## Global Constraints

- O número do cartão nunca passa pelo nosso servidor; token do cartão e `MP_ACCESS_TOKEN` nunca vão para log nem resposta.
- O preço vem do banco, nunca do navegador. 1 parcela.
- Plano só com cobrança aprovada. Tolerância de 3 dias na renovação (`GRACE_DAYS = 3`); reembolso em 7 dias (`REFUND_DAYS = 7`).
- Promoção: `PROMO_SLOTS = 5`, `PROMO_CHARGES = 3`, centavos starter 2390, pro 5590, editor 9590, studio 15990, só com `LAUNCH_PROMO_UNTIL=AAAA-MM-DD` (vale até o fim do dia em -03:00).
- Limite: 5 tentativas de assinar por conta em 24 h; 10 por minuto por IP.
- Sem `MP_ACCESS_TOKEN` **e** `MP_PUBLIC_KEY`, tudo continua como hoje ("Pagamento em breve").
- Sem webhook, Pix, boleto, plano anual, pro rata, nota fiscal ou e-mails próprios.
- Textos em pt-BR; arquivos UTF-8 sem BOM; teste que falha antes do código.
- Commits locais por tarefa; `git push` só no fim, com `tsc` (os dois) e a suíte passando. **Publicar na VPS não faz parte deste plano.**

## Review Focus

1. Assinatura antiga (depois de troca) cobrando ou sendo reembolsada: não pode mudar o plano atual. (Tarefa 4)
2. Mercado Pago fora do ar ao cancelar: erro na tela, nada marcado como cancelado. (Tarefa 5)
3. Resposta perdida ao criar: não nasce segunda assinatura. (Tarefa 3)
4. Cobrança adiantada em horas ou aprovada na 8ª tentativa: paga o ciclo certo. (Tarefa 4)
5. Site e worker consultando juntos: um pagamento e um crédito só. (Tarefa 4)

---

### Task 1: Banco e créditos presos ao pagamento

**Files:** Create `packages/db/migrations/021_subscriptions.sql` · Modify `packages/credits/src/plans.ts` · Test `packages/credits/test/plans.test.ts`

**Interfaces (Produces):** `PlanState.paidUntil: Date | null`. `setPlan` zera `users.subscription_id` e `users.plan_paid_until`.

- [ ] **Step 1: Teste que falha** (no fim de `plans.test.ts`)

```ts
describe("plano pago pelo Mercado Pago", () => {
  const T = new Date("2026-12-01T12:00:00Z");
  it("o crédito do ciclo novo só entra quando o ciclo está pago", async () => {
    const u = await seedUser(pool);
    await setPlan(pool, u, "starter", T);
    await pool.query("UPDATE users SET plan_paid_until = '2027-01-01T12:00Z', plan_ends_at = '2027-01-04T12:00Z' WHERE id = $1", [u]);
    const later = new Date("2027-01-02T12:00:00Z");
    await syncPlanCredits(pool, u, later);
    expect(await getBalance(pool, u)).toBe(0);
    expect((await planState(pool, u, later))!.ended).toBe(false);
    await pool.query("UPDATE users SET plan_paid_until = '2027-02-01T12:00Z', plan_ends_at = '2027-02-04T12:00Z' WHERE id = $1", [u]);
    await syncPlanCredits(pool, u, later);
    await syncPlanCredits(pool, u, later);
    expect(await getBalance(pool, u)).toBe(210);
  });
  it("plano dado pelo admin solta a assinatura", async () => {
    const u = await seedUser(pool);
    await pool.query("UPDATE users SET plan_paid_until = now() WHERE id = $1", [u]);
    await setPlan(pool, u, "pro", T);
    expect((await planState(pool, u, T))!.paidUntil).toBeNull();
  });
});
```

- [ ] **Step 2:** `npx --no-install vitest run packages/credits` → FAIL (coluna inexistente).
- [ ] **Step 3: Migração**

```sql
-- Assinaturas no Mercado Pago (docs/superpowers/specs/2026-11-30-assinaturas-mercado-pago-design.md).
CREATE TABLE subscriptions (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),  -- vai como external_reference
  user_id           uuid NOT NULL REFERENCES users(id),
  plan_id           text NOT NULL REFERENCES plans(id),
  mp_id             text UNIQUE,
  payer_email       text NOT NULL,
  status            text NOT NULL DEFAULT 'creating' CHECK (status IN ('creating','pending','active','cancelled')),
  end_reason        text CHECK (end_reason IN ('rejected','user','refund','gateway','replaced','admin')),
  amount_minor      integer NOT NULL CHECK (amount_minor > 0),   -- cobrado hoje
  full_amount_minor integer NOT NULL CHECK (full_amount_minor > 0),
  promo             boolean NOT NULL DEFAULT false,
  started_at        timestamptz,                                 -- primeira cobrança aprovada
  paid_until        timestamptz,
  checked_at        timestamptz,
  cancelled_at      timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX subscriptions_user_idx ON subscriptions (user_id, created_at DESC);
CREATE UNIQUE INDEX subscriptions_one_processing_idx ON subscriptions (user_id) WHERE status IN ('creating','pending');
-- subscription_id: a assinatura que manda no plano hoje (nulo = dado pelo admin).
ALTER TABLE users ADD COLUMN subscription_id uuid REFERENCES subscriptions(id), ADD COLUMN plan_paid_until timestamptz;
ALTER TABLE plans ADD COLUMN promo_price_minor integer CHECK (promo_price_minor > 0);
UPDATE plans SET promo_price_minor = v.p FROM (VALUES ('starter',2390),('pro',5590),('editor',9590),('studio',15990)) AS v(id,p) WHERE plans.id = v.id;
CREATE UNIQUE INDEX payments_external_idx ON payments (provider, external_ref) WHERE external_ref IS NOT NULL;
```

- [ ] **Step 4:** em `plans.ts`: `planState` lê `u.plan_paid_until`; `syncPlanCredits` só quer o crédito se `!s.paidUntil || s.cycle.start < s.paidUntil`; os dois `UPDATE` de `setPlan` zeram `subscription_id` e `plan_paid_until`.
- [ ] **Step 5:** `npx --no-install vitest run packages/credits` → PASS. Commit `feat: banco das assinaturas e credito preso ao pagamento`.

### Task 2: Cliente do Mercado Pago

**Files:** Create `packages/billing/{package.json,src/index.ts,src/mp.ts}`, `packages/billing/test/{mp.test.ts,fake-mp.ts}` · Modify `apps/web/package.json`, `apps/worker/package.json` (dependência `@alx/billing`), `apps/web/next.config.ts` (`transpilePackages`), `.env.example` (`MP_ACCESS_TOKEN=`, `MP_PUBLIC_KEY=`, `LAUNCH_PROMO_UNTIL=`) · depois `pnpm install`

**Interfaces (Produces):**

```ts
export type MpConfig = { accessToken: string; publicKey: string };
export function mpFromEnv(env?: Record<string, string | undefined>): MpConfig | null;
export type MpSubscription = { id: string; status: "pending" | "authorized" | "paused" | "cancelled"; externalReference: string | null };
export type MpCharge = { paymentId: string; status: "approved" | "rejected" | "refunded" | "charged_back" | "pending"; amountMinor: number; at: Date };
export type MpClient = {
  create(i: { reference: string; reason: string; payerEmail: string; cardToken: string; amountMinor: number; backUrl: string }): Promise<MpSubscription>;
  get(id: string): Promise<MpSubscription>;
  find(reference: string, payerEmail: string): Promise<MpSubscription | null>;
  cancel(id: string): Promise<void>;
  setAmount(id: string, amountMinor: number): Promise<void>;
  charges(id: string): Promise<MpCharge[]>;
  refund(paymentId: string): Promise<void>;
  ping(): Promise<void>;
};
export class MpError extends Error { status: number } // 0 = sem resposta
export function mpClient(accessToken: string, fetchFn?: typeof fetch, base?: string): MpClient;
// test/fake-mp.ts
export function fakeMp(): MpClient & { subs: Map<string, MpSubscription & { amountMinor: number }>; charge(id: string, status: MpCharge["status"], at: Date): string; fail(method: keyof MpClient, status: number, o?: { afterEffect?: boolean }): void; calls: string[] };
```

Chamadas (base `https://api.mercadopago.com`, `Authorization: Bearer`, prazo 10 s):

| Método | Pedido |
|---|---|
| create | `POST /preapproval` `{reason, external_reference, payer_email, card_token_id, status:"authorized", back_url, auto_recurring:{frequency:1, frequency_type:"months", transaction_amount: reais, currency_id:"BRL"}}` |
| get | `GET /preapproval/{id}` |
| find | `GET /preapproval/search?payer_email=` e filtra `external_reference` |
| cancel / setAmount | `PUT /preapproval/{id}` `{status:"cancelled"}` / `{auto_recurring:{transaction_amount, currency_id:"BRL"}}` |
| charges | `GET /authorized_payments/search?preapproval_id=` (paginar por `paging.total`), e para cada `payment.id` um `GET /v1/payments/{id}`: `status`, `transaction_amount`, `date_approved` (sem ela, `debit_date` da fatura) |
| refund | `POST /v1/payments/{id}/refunds`, `X-Idempotency-Key: refund-{id}` |
| ping | `GET /preapproval/search?limit=1` |

Ler `canceled` e `cancelled` como `cancelled` (a documentação usa as duas). Status de pagamento fora da lista vira `pending`.

- [ ] **Step 1: Testes que falham** (`mp.test.ts`, com `fetch` falso que grava os pedidos):
  - `mpFromEnv` devolve null se faltar qualquer das duas chaves.
  - `create` com `amountMinor: 2990` manda `transaction_amount: 29.9`, `status: "authorized"` e o cabeçalho Bearer.
  - `charges` com fatura sem `payment` (ignorada), `"24.50"` vira 2450, `canceled` vira `pending`.
  - HTTP 400 lança `MpError` com `status 400`; `fetch` que rejeita lança `status 0`; a mensagem do erro não contém o token de acesso nem o do cartão.
- [ ] **Step 2:** `npx --no-install vitest run packages/billing` → FAIL.
- [ ] **Step 3:** implementar `mp.ts` e `fake-mp.ts`.
- [ ] **Step 4:** mesmo comando → PASS; `npx --no-install tsc --noEmit -p tsconfig.json` limpo. Commit `feat: cliente do Mercado Pago`.

### Task 3: Assinar

**Files:** Create `packages/billing/src/{rules.ts,subscribe.ts}`, `packages/billing/test/subscribe.test.ts`

**Interfaces:**

```ts
export const GRACE_DAYS = 3, REFUND_DAYS = 7, PROMO_SLOTS = 5, PROMO_CHARGES = 3;
export type BillingDeps = { pool: Pool; mp: MpClient; now: () => Date; backUrl: string; promoUntil?: string; log?: (line: string) => void };
export type Offer = { planId: string; priceMinor: number; promoPriceMinor: number | null };
export function offers(d: Pick<BillingDeps, "pool" | "now" | "promoUntil">, userId: string): Promise<Offer[]>; // planos 'paid' ativos
export type SubscribeResult =
  | { ok: true; id: string; state: "pending" | "checking" }
  | { ok: false; reason: "unavailable_plan" | "not_allowed" | "processing" | "same_plan" | "card_refused" };
export function subscribe(d: BillingDeps, i: { userId: string; planId: string; cardToken: string; payerEmail: string }): Promise<SubscribeResult>;
```

Regras: `not_allowed` para plano `legacy` ou conta suspensa. `same_plan` se a assinatura que manda é do mesmo plano e ainda não acabou (ativa, ou cancelada com `paid_until` no futuro). `processing` se já há `creating`/`pending`. Promoção: dentro do prazo, conta que nunca teve cobrança aprovada, e menos de 5 assinaturas `promo` que estejam `creating`/`pending`/`active` ou com `started_at`; contar e inserir na mesma transação sob `pg_advisory_xact_lock(hashtext('promo'))`. A linha nasce `creating` **antes** da chamada. `MpError` 4xx → `cancelled`/`rejected`, `card_refused`. Erro 0 ou 5xx → `find`; achou, `pending`; senão fica `creating` e responde `checking`. `reason` = `ALXclips <nome do plano>`.

- [ ] **Step 1: Testes que falham**

```ts
it("cria a assinatura com o preço do banco e não libera nada ainda", async () => {
  const u = await seedUser(pool); await toTrial(u);
  const r = await subscribe(d, input(u, "pro"));
  expect(r).toMatchObject({ ok: true, state: "pending" });
  expect([...mp.subs.values()][0]!.amountMinor).toBe(6990);
  expect((await planState(pool, u, T))!.planId).toBe("teste");
});
it("dois cliques ao mesmo tempo: uma assinatura só", async () => {
  const [a, b] = await Promise.all([subscribe(d, input(u, "pro")), subscribe(d, input(u, "pro"))]);
  expect([a.ok, b.ok].sort()).toEqual([false, true]);
  expect(mp.subs.size).toBe(1);
});
it("resposta perdida: acha a assinatura criada em vez de criar outra", async () => {
  mp.fail("create", 0, { afterEffect: true });
  expect(await subscribe(d, input(u, "pro"))).toMatchObject({ ok: true, state: "pending" });
  expect(mp.subs.size).toBe(1);
});
```

Mais, no mesmo formato: sem resposta e sem assinatura criada → `checking` e novo pedido dá `processing`; 400 → `card_refused`, linha `cancelled`, novo pedido permitido; `beta` → `not_allowed`; `teste` e `business` → `unavailable_plan`; promoção: com `promoUntil: "2026-12-10"` em 2026-12-01 o Pro sai por 5590, a 6ª conta paga 6990, recusa devolve a vaga, depois de `2026-12-11T03:00:00Z` não há promoção.

- [ ] **Step 2:** rodar → FAIL. **Step 3:** implementar. **Step 4:** PASS; commit `feat: assinar pelo Mercado Pago`.

### Task 4: Consultar, liberar, renovar e encerrar

**Files:** Create `packages/billing/src/sync.ts`, `packages/billing/test/sync.test.ts`

**Interfaces (Consumes):** Tarefas 1 a 3. **Produces:**

```ts
export function paidThrough(approved: Date[]): { startedAt: Date; paidUntil: Date } | null;
export function syncSubscription(d: BillingDeps, id: string): Promise<void>;
export function syncDue(d: BillingDeps): Promise<number>; // quantas consultou; erro de uma não para as outras
```

`paidThrough`: `startedAt` = a menor data; `paidUntil` = o maior entre `cycleOf(startedAt, startedAt).end` e `cycleOf(startedAt, data + 5 dias).end` de cada cobrança seguinte.

`syncSubscription`, sob `pg_advisory_xact_lock(hashtext('sub:' || userId))` (chamar `syncPlanCredits` só depois do `COMMIT`: ele usa outra trava):

1. `creating`: `find`; achou → `pending`; não achou e criada há mais de 10 min → `cancelled`/`gateway`.
2. Grava cada cobrança aprovada em `payments` (`provider 'mercadopago'`, `external_ref` = id, `created_at` = data), sem duplicar; `refunded`/`charged_back` → `status 'refunded'`.
3. Reembolso ou contestação **novos**: cancela no MP, `cancelled`/`refund`; se ela manda no plano, `plan_ends_at = now`.
4. Nunca paga e com cobrança `rejected`: cancela no MP, `cancelled`/`rejected`.
5. Com cobrança aprovada: grava `started_at`/`paid_until`; `pending` vira `active`. Ela **manda** no plano se já é `users.subscription_id`, ou se é a primeira vez e nenhuma assinatura mais nova manda. Mandando: `users.plan_id`, `plan_started_at = started_at`, `plan_paid_until`, `plan_ends_at = paid_until + 3 dias` (sem os 3 dias se cancelada), `subscription_id`.
6. Status `cancelled` no MP → `cancelled`/`gateway` e `plan_ends_at = paid_until` se manda.
7. Assinatura `active` que não manda, ou viva de conta suspensa: cancela no MP (`replaced`/`admin`); falhou, tenta na próxima.
8. `promo` com 3 cobranças aprovadas e valor menor que o cheio: `setAmount`, atualiza `amount_minor`.

`syncDue` consulta, pelo `checked_at`: `creating`/`pending` a cada 55 s; `active` a cada 1 h; `cancelled` com `mp_id`, a cada 1 h, se `paid_until > now` ou (sem `paid_until` e cancelada há menos de 2 dias).

- [ ] **Step 1: Testes que falham** (T = `2026-12-01T12:00:00Z`)

```ts
it("paidThrough: adiantada ou na 8ª tentativa paga o ciclo certo", () => {
  const d = (s: string) => new Date(s);
  expect(paidThrough([T])).toEqual({ startedAt: T, paidUntil: d("2027-01-01T12:00:00Z") });
  for (const second of ["2027-01-01T08:00:00Z", "2027-01-09T12:00:00Z"])
    expect(paidThrough([d(second), T])!.paidUntil).toEqual(d("2027-02-01T12:00:00Z"));
});
it("primeira cobrança aprovada libera o plano; consultar de novo e em paralelo não repete nada", async () => {
  const { u, id, mpId } = await subscribed("pro");
  mp.charge(mpId, "approved", T);
  await Promise.all([syncSubscription(d, id), syncSubscription(d, id)]);
  await syncSubscription(d, id);
  expect(await planState(pool, u, T)).toMatchObject({ planId: "pro", ended: false, endsAt: new Date("2027-01-04T12:00:00Z") });
  expect(await getBalance(pool, u)).toBe(550);
  expect((await pool.query("SELECT amount_minor, status FROM payments WHERE user_id=$1", [u])).rows).toEqual([{ amount_minor: 6990, status: "paid" }]);
});
it("assinatura antiga depois da troca não mexe no plano novo", async () => { /* starter ativa → assina pro → aprovada: starter vira 'replaced' no fake; depois mp.charge(antiga,'refunded') e syncSubscription(antiga): plano segue pro, ended false */ });
```

Mais, um teste por regra: recusada na estreia (nada liberado, cancelada no fake); renovação recusada → em `paid_until + 2 dias` ativo e sem créditos novos, em `+ 4 dias` `ended`; aprovada depois → volta; cancelada no MP → `endsAt = paid_until`; reembolso na assinatura que manda → `ended` na hora, pagamento `refunded`, créditos 0; troca recusada → plano antigo intacto; pendente cancelada que cobra mesmo assim → plano até `paid_until`, sem tolerância; conta suspensa → cancelada no fake; 3ª cobrança promocional → valor no fake 6990; `syncDue` respeita os intervalos e segue após erro de uma.

- [ ] **Step 2:** rodar → FAIL. **Step 3:** implementar. **Step 4:** PASS; commit `feat: libera, renova e encerra o plano pelas cobrancas`.

### Task 5: Cancelar e reembolsar

**Files:** Create `packages/billing/src/cancel.ts`, `packages/billing/test/cancel.test.ts`

**Interfaces (Produces):**

```ts
export function cancelSubscription(d: BillingDeps, id: string, why: "user" | "admin"): Promise<void>; // MpError se o MP falhar; nada muda
export function refundEligible(db: Queryable, id: string, now: Date): Promise<boolean>;
export function refundSubscription(d: BillingDeps, id: string): Promise<"ok" | "not_eligible" | "refund_failed">;
```

Elegível: primeira assinatura da conta que teve cobrança aprovada, até 7 dias de `started_at`, com pagamento ainda `paid`. Reembolso: cancela no MP, depois `refund` de cada cobrança aprovada; falhou o reembolso, a assinatura fica cancelada e devolve `refund_failed`. Repetir `cancel` numa cancelada não faz nada.

- [ ] **Step 1: Testes que falham:** cancelar → `endsAt = paid_until`; `mp.fail("cancel", 0)` → rejeita e a linha continua `active`; reembolso no dia 7 → `"ok"`, `ended`, pagamento `refunded`; dia 7 + 1 min → `"not_eligible"`; segunda assinatura → `"not_eligible"`; `mp.fail("refund", 500)` → `"refund_failed"`, cancelada, pagamento `paid`.
- [ ] **Step 2–4:** FAIL → implementar → PASS; commit `feat: cancelar e reembolsar assinatura`.

### Task 6: API do site

**Files:** Create `apps/web/lib/billing.ts`, `apps/web/app/api/subscriptions/route.ts`, `.../[id]/route.ts`, `.../[id]/refund/route.ts`, `apps/web/test/billing.test.ts` · Modify `apps/web/lib/rate-limit.ts`, `apps/web/lib/me.ts`, `apps/web/test/{rate-limit,me}.test.ts`

**Interfaces (Produces):**

```ts
export type WebBillingDeps = { pool: Pool; secret?: string; billing: BillingDeps | null; publicKey: string; captcha: { siteKey: string; secretKey: string } | null; fetchFn?: typeof fetch; now?: () => Date };
export type SubscriptionView = { id: string; planId: string; planName: string; status: "processing" | "active" | "late" | "cancelled"; amountMinor: number; fullAmountMinor: number; paidUntil: number | null; endsAt: number | null; refundable: boolean };
export type BillingView = { enabled: boolean; publicKey: string; siteKey: string; allowed: boolean; offers: Offer[]; current: SubscriptionView | null; processing: SubscriptionView | null; lastRejected: boolean };
export function billingDepsFromEnv(pool: Pool): WebBillingDeps;
export function handleBilling(req, d): Promise<Response>;                 // GET  → 200 BillingView
export function handleSubscribe(req, d): Promise<Response>;               // POST {planId, cardToken, email, captcha} → 202 {id, state}
export function handleCancel(req, id: string, d): Promise<Response>;      // DELETE → 200
export function handleRefund(req, id: string, d): Promise<Response>;      // POST → 200
```

`late` = ativa com `paid_until` no passado. `enabled` = há chaves do MP **e** do captcha. `backUrl` = origem de `WEB_REDIRECT_URI` + `/app/planos`; se não for https, `https://www.mercadopago.com.br`. Limite por conta com `reserve` (`assinar:<userId>`, 5, 24 h), depois de validar os campos e o captcha. Em `rate-limit.ts`, escrita em `/api/subscriptions` → `["subscribe", 10]`. Em `me.ts`, com assinatura mandando e ainda renovando: `renewsAt = paidUntil`, `endsAt = null`.

Erros (status, texto): sem chaves 503 "O pagamento ainda não está disponível."; captcha 422 "Confirme que você não é um robô."; campos 422 "Confira os dados do cartão e tente de novo." (e-mail até 254, token até 200); limite 429 "Muitas tentativas hoje. Tente de novo amanhã."; `unavailable_plan` 422 "Esse plano não está disponível."; `not_allowed` 403 "Sua conta não pode assinar. Fale com a gente."; `processing` 409 "Já há um pagamento em processamento."; `same_plan` 409 "Você já tem esse plano."; `card_refused` 422 "O cartão foi recusado. Confira os dados ou use outro."; assinatura de outra pessoa 404; `MpError` no cancelar 502 "O Mercado Pago não respondeu. Nada mudou; tente de novo."; `not_eligible` 422 "O reembolso pelo site vale só nos 7 primeiros dias da primeira assinatura."; `refund_failed` 502 "A cobrança foi cancelada, mas o reembolso falhou. Escreva para contatoalxclips@gmail.com."

- [ ] **Step 1: Testes que falham:** um por linha de erro acima, 401 sem sessão nas quatro, o preço enviado no corpo é ignorado, 6ª tentativa dá 429, resposta e `console` não contêm o token do cartão, `/api/me` renovando e cancelado.
- [ ] **Step 2–4:** FAIL → implementar → PASS (`apps/web`); `tsc` dos dois; commit `feat: rotas de assinatura`.

### Task 7: Worker, admin e Saúde

**Files:** Create `apps/worker/src/billing/job.ts` · Modify `apps/worker/src/main.ts`, `apps/web/lib/{admin,health}.ts`, `apps/web/app/api/admin/{plan,suspend}/route.ts`, `packages/admin/src/people.ts`, `apps/web/app/admin/usuarios/page.tsx` · Test `apps/web/test/{admin,health}.test.ts`, `apps/worker/test/billing-job.test.ts`

**Interfaces (Produces):** `startBillingJob(d: BillingDeps | null, everyMs = 60_000): () => void` (não roda duas rodadas juntas; `null` não faz nada); `AdminDeps.billing?: BillingDeps | null`; `HealthDeps.payments: (() => Promise<unknown>) | null`; `usersWithBalance` devolve `subscription: "creating" | "pending" | "active" | null`.

Admin: com assinatura viva, trocar plano → 422 "Essa conta tem assinatura no Mercado Pago. Cancele antes de trocar o plano."; "cancelar" usa `cancelSubscription(..., "admin")` em todas, e se o MP falhar responde 502 sem mudar nada. Suspender tenta cancelar; se falhar, suspende assim mesmo e devolve `warning` "A assinatura ainda não foi cancelada; o servidor vai tentar de novo." (o `syncDue` tenta). Para isso, o passo 7 da Tarefa 4 precisa do `syncDue` alcançar contas suspensas (já alcança: assinaturas vivas).

Saúde: item `mercadopago`, rótulo "Pagamentos (Mercado Pago)", depois de `storage`; `null` → ok "Desligado: faltam as chaves."; senão `ping` → ok "Respondendo." ou down.

- [ ] **Step 1: Testes que falham** para cada frase acima, o `usuarios` mostrando a situação, a nova ordem de ids na Saúde, e o job: duas chamadas lentas não se sobrepõem.
- [ ] **Step 2–4:** FAIL → implementar → PASS; commit `feat: assinaturas no worker, admin e saude`.

### Task 8: Tela Planos

**Files:** Create `apps/web/components/billing/{subscribe-dialog,subscription-card}.tsx` · Modify `apps/web/app/app/planos/planos-panel.tsx`, `apps/web/components/{plan-cards,landing}.tsx`, `apps/web/app/page.tsx` · Test `apps/web/test/{plan-table,landing}.test.ts`, `apps/web/test/billing-ui.test.ts`

**Interfaces:** `PlanCards({ current, offers?, onSubscribe? })`; `SubscriptionCard({ view: SubscriptionView, onCancel, onRefund })`; `SubscribeDialog({ plan, offer, publicKey, siteKey, switching: boolean, onClose, onDone })`; `Landing({ paid?: boolean })`.

Textos: botão "Assinar" (ou "Trocar para este"); promoção "R$ 55,90 nas 3 primeiras cobranças, depois R$ 69,90"; processando "Processando o pagamento. A liberação leva cerca de 1 hora."; atrasado "Pagamento não aprovado. O plano para em <dia>."; recusado "O cartão foi recusado na cobrança. Tente outro."; troca "O novo plano é cobrado agora, pelo valor cheio. O atual é cancelado quando o pagamento for aprovado, sem desconto dos dias que sobraram."; botões "Cancelar assinatura" e "Cancelar e receber o dinheiro de volta", os dois com confirmação no `Modal`; rodapé do formulário "O cartão vai direto para o Mercado Pago; o ALXclips não o vê." Landing com `paid`: "Assine na tela Planos, com cartão." no lugar de "Pagamento em breve: por enquanto o plano é liberado pela equipe."

Formulário: `Modal` com `Turnstile`; só depois do captcha carrega `https://sdk.mercadopago.com/js/v2` (uma vez, como `components/auth/turnstile.tsx`) e cria `new MercadoPago(publicKey, {locale:"pt-BR"}).bricks().create("cardPayment", …)` com `initialization.amount` em reais, sem `payer.email`, `customization.paymentMethods.maxInstallments: 1`, tema `dark`. `onSubmit({token, payer})` faz o POST; ao fechar, `unmount()`. Erro do servidor aparece em `role="alert"` e pede captcha novo.

- [ ] **Step 1: Testes que falham** (`renderToStaticMarkup`): cada texto no estado certo; sem `offers` não há "Assinar" nem "23,90"; painel desligado mantém "Pagamento em breve"; `Landing` com e sem `paid`.
- [ ] **Step 2–4:** FAIL → implementar → PASS; `tsc` dos dois.
- [ ] **Step 5:** no navegador (`preview_start`), abrir Planos, o formulário e os estados; conferir console sem erro. Commit `feat: assinar e cancelar na tela Planos`.

### Task 9: Textos, teste real com chaves de teste e envio

**Files:** Modify `apps/web/app/{termos,privacidade}/page.tsx` (data nova), `apps/web/test/{terms,privacy}.test.ts`, `CLAUDE.md`, a spec

- [ ] **Step 1: Testes que falham:** termos contêm "renova todo mês", "3 dias", "7 dias", "reembolso", "cancelar", "sem desconto", "3 primeiras cobranças" e não contêm "não há cobrança"; privacidade contém "Mercado Pago", "não guardamos o número do cartão" e o que guardamos (e-mail do pagamento, situação e valores).
- [ ] **Step 2–4:** escrever os textos pelas regras da spec; a frase dos cookies só depois do Step 5. PASS.
- [ ] **Step 5: Teste com o Mercado Pago de verdade** (chaves de teste no `.env`, site e worker no PC; comprador e cartões de teste). Conferir e anotar na spec, em "A conferir": chaves de teste bastam para `authorized`; débito; `cancelled` aceito no `PUT`; campos de `authorized_payments`; cookies que o script grava; recusa (titular `OTHE`); reembolso. O que divergir: teste que falha primeiro, depois a correção.
- [ ] **Step 6:** `npx --no-install tsc --noEmit -p tsconfig.json`, o mesmo com `-p apps/web/tsconfig.json` e `npx --no-install vitest run` → tudo passa. Atualizar `CLAUDE.md` (seção curta "Assinaturas"). Commit e `git push origin main`.
- [ ] **Step 7:** parar e mostrar ao dono os textos de Termos e Privacidade. Publicação (migração, chaves de produção na VPS, compra real) só com o aval dele.
