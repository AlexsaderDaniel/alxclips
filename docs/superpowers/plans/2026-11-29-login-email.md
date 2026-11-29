# Conta com e-mail e senha: plano

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (execução na própria sessão).

**Goal:** conta por e-mail e senha, com a Twitch conectada depois, e aceite dos termos.

**Architecture:** código próprio sobre o cookie `iron-session` atual; tokens e tentativas no Postgres; Resend e Turnstile por `fetch`, atrás de uma função cada.

**Spec:** `docs/superpowers/specs/2026-11-28-login-email-design.md`

## Global Constraints

- Sem dependência nova; TDD; UTF-8 sem BOM; textos em pt-BR; `tsc` (raiz e web) e suíte inteira passando.
- **Não publicar na VPS** (migração, texto legal e chaves): perguntar antes. `scripts/motion/*` não rastreado é de outra sessão: não tocar.
- Valores: senha 8–200, `scrypt` N=32768 r=8 p=3; nome 2–40; link 32 bytes, 1 h, uso único, só o SHA-256 no banco; Twitch ≥ 60 dias (`TWITCH_MIN_DAYS`, nunca exibido); versão dos termos `2026-11-29`.
- Limites: login errado 5 por e-mail+IP e 20 por IP em 15 min, 20 por e-mail em 1 h; pedido de link 5 por IP e 3 por e-mail em 1 h.

## Review Focus

- Pedidos de login em paralelo não passam do limite (a tentativa é reservada antes de conferir a senha).
- Dois cliques no mesmo link criam uma conta só.
- E-mail com maiúsculas/espaços cai na mesma conta; resposta não revela se a conta existe.
- Cookie antigo (sem versão) segue valendo; conta suspensa perde o acesso.
- Conta sem Twitch não monitora, não exporta, não gera voz nem envia arquivo, e o aviso não diz "teste terminou".

### Task 1: base e rotas de e-mail

**Files:** `packages/db/migrations/019_email_accounts.sql`; `apps/web/lib/{password,mail,captcha,attempts,email-auth,terms}.ts`; `lib/config.ts`; rotas `app/api/auth/{link,senha,entrar}`; `test/email-auth.test.ts`.

**Interfaces:** `configFromEnv().email: { siteKey, secretKey, resendKey?, from } | null` (nulo = produção sem as 4 chaves); `handleLink | handleSetPassword | handlePasswordLogin(req, {pool, cfg, fetchFn?, now?, send?})`; `tokenInfo(pool, token, now?) → {email, isNew} | null`.

### Task 2: sessões

**Files:** `lib/session.ts` (`Session.v`; `requireUser(req, {pool, secret})` confere versão e status no banco), todos os chamadores, `lib/page-session.ts`, `apps/realtime/src/server.ts`; testes.

### Task 3: Twitch, teste e bloqueios

**Files:** `packages/twitch/src/helix.ts` (`createdAt`), `packages/db/src/connections.ts` (`saveTokens`), `packages/credits/src/plans.ts` (`notStarted`), `lib/auth.ts` (`handleLinkTwitch`; "Entrar com Twitch" sem conta → `/?erro=sem-conta`; sai `CONVIDADOS`), `lib/{monitors,uploads,voice,export-routes}.ts`, `packages/exports/src/create.ts`, rota `app/api/auth/conectar-twitch`; testes.

### Task 4: telas e textos

**Files:** `app/{entrar,criar-conta,esqueci-senha,senha}`, `components/auth/*`, `components/landing.tsx`, `components/app-shell.tsx`, `monitores-panel.tsx`, `planos-panel.tsx`, `lib/me.ts`, admin (`people.ts` e páginas), privacidade, termos, `.env.example`, `CLAUDE.md`; testes.

### Task 5: verificação

Suíte, `tsc`, build; percurso no navegador (criar conta, entrar, trocar senha, conectar Twitch bloqueado); revisão do diff; commit e push.
