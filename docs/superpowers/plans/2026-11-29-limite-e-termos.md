# Limite de pedidos e termos de uso: plano

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (execução na própria sessão, escolhida pelo dono ao aprovar).

**Goal:** limitar pedidos por IP e publicar os termos de uso.

**Architecture:** contador em memória no processo único do `next start`, chamado pelo `proxy.ts` do Next 16 e, no envio de arquivo, pela própria rota (o proxy cortaria corpos acima de 10 MB). Termos usam o mesmo componente de página da privacidade.

**Spec:** `docs/superpowers/specs/2026-11-29-limite-e-termos-design.md`

## Global Constraints

- Sem dependência nova; TDD; UTF-8 sem BOM; textos em pt-BR.
- Limites por IP e minuto: login 20, voz 10, exportar 10, enviar 30, outras alterações 120, leitura 600.
- Não mexe em Caddy, banco ou segredos. Termos não vão ao ar antes de o dono ler.

## Review Focus

- IP falso no `X-Forwarded-For`: vale só o último valor.
- Envio de arquivo acima de 10 MB continua inteiro (rota fora do proxy).
- Uso normal (telas que consultam a cada 5 s, muitas miniaturas) não é barrado.
- A contagem de fato acumula entre pedidos no servidor compilado.
- Mapa de contagem não cresce para sempre.

### Task 1: limite de pedidos

**Files:** criar `apps/web/lib/rate-limit.ts`, `apps/web/proxy.ts`, `apps/web/test/rate-limit.test.ts`; alterar `apps/web/app/api/projects/[id]/assets/route.ts`.

**Interfaces:** `createLimiter(now?: () => number): (req: Request) => Response | null`; `limit` = instância única; `config.matcher` do proxy exclui `api/projects/<id>/assets`, `_next/`, `editor/` e caminhos com ponto.

- [ ] Teste que falha: 21º pedido de login no minuto dá 429 com `retry-after`; libera após 60 s; cada limite da tabela; IPs separados; só o último `X-Forwarded-For` conta; matcher deixa o envio de fora.
- [ ] Implementar; teste passa.
- [ ] `tsc`, suíte inteira, e conferir no servidor compilado com pedidos reais (429 aparece; envio de 12 MB chega inteiro).
- [ ] Commit `feat: limite de pedidos por IP`, push, publicar na VPS se nenhum monitor estiver gravando.

### Task 2: termos de uso

**Files:** criar `apps/web/components/legal-page.tsx`, `apps/web/app/termos/page.tsx`, `apps/web/test/terms.test.ts`; alterar `apps/web/app/privacidade/page.tsx` (usa o componente; cita o IP usado no limite), `apps/web/components/landing.tsx` (link), `apps/web/test/landing.test.ts`, `CLAUDE.md`.

- [ ] Teste que falha: `/termos` cita responsável, e-mail, "18 anos", "permissão", "suspender", "48 horas", "7 dias", "não é afiliado à Twitch", link da privacidade; a inicial leva até ela.
- [ ] Implementar; `tsc` e testes passam; ver a página no navegador.
- [ ] **Parar:** mostrar o texto ao dono. Commit e publicação só depois do aval.
