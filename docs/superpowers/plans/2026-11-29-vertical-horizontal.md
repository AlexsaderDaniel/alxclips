# Cortes em vertical e horizontal: plano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** cortes de até 2 min que saem em vertical (com câmera em cima) e horizontal, escolhidos em Cortes; Monitores limpo e com vida.

**Architecture:** o arquivo guardado continua sendo a tela inteira; o formato é só o projeto (JSON). Vertical com câmera são duas camadas do mesmo asset, cada uma com `crop` (origem) e `frame` (destino). Uma função pura (`applyFraming`) monta isso para site, worker e editor.

**Tech Stack:** Next.js, Node, Postgres, ffmpeg, OpenReel (sem mudar o patch).

**Spec:** `docs/superpowers/specs/2026-11-29-vertical-horizontal-design.md`

**Execução:** nesta sessão (o dono liberou: "pode fazer, ajustamos depois").

## Global Constraints

- Duração 15 000 a 120 000 ms; margens 12 000 / 8 000 ms; intervalo 60 000 ms; "Cortar agora" segue com 45 s.
- Parte da câmera entre 25% e 50% da altura; caixas com no mínimo 0,05 de lado.
- Textos em pt-BR; TDD; UTF-8 sem BOM; não alterar o patch do OpenReel.
- Não publicar na VPS (há migração e o login por e-mail não publicado).

## Review Focus

- Fonte que não é 16:9 (vertical, 4:3): o enquadramento nunca sai de 0..1 nem distorce.
- Abrir o editor num corte com câmera, sem mexer: nada é salvo (ida e volta idêntica).
- Dividir um clipe no editor: o pedaço novo continua no mesmo lugar da tela.
- Exportação com câmera: o som sai uma vez só.
- Enquadramento de outra pessoa ou de outro canal nunca é aplicado.

---

### Task 1: até 2 minutos e Monitores limpo

**Files:** `apps/web/lib/cut-styles.ts`, `lib/monitors.ts`, `app/app/monitores-panel.tsx`, `components/landing.tsx`, `components/landing-art.tsx`; testes `test/{cut-styles,monitors,landing}.test.ts`.

**Produces:** `CUT_SPEC: ProfileSpec` (aspect "9:16"); `cutProfile(advanced?: unknown): {ok:true;value:ProfileSpec}|{ok:false;error:string}`.

- [ ] Testes: `cutProfile()` = `{15000,120000,12000,8000,60000,"9:16"}`; ajuste fino e limites como antes; `POST /api/monitors` sempre passa `profile`, ignora `style`/`aspect`; landing sem "Três estilos" e citando "2 minutos".
- [ ] Ver falhar, implementar, ver passar.
- [ ] Tela: tirar os dois grupos de botões; linha "Cortes de até 2 minutos, em vertical e horizontal." antes do Avançado.

### Task 2: enquadramento no projeto

**Files:** `packages/project/{schema/projeto.v1.schema.json,src/types.ts,src/framing.ts,src/index.ts}`, `test/framing.test.ts`.

**Produces:** `Transform.frame?: Crop`; `type Framing = {camera: Crop|null; action: Crop|null}`; `parseFraming(v: unknown): Framing|null`; `CAMERA_TRACK_ID = "t_camera"`; `applyFraming(p: Project, aspect: "9:16"|"16:9", framing: Framing|null): Project` (grava `ext.framing`, preserva shortSide e fps); `removeCamera(p: Project): Project`.

- [ ] Testes: 16:9 = crop inteiro sem câmera; 9:16 sem framing = recorte central; só ação = crop na proporção 9:16 centrado na caixa; com câmera 16:9 → altura 608/1920, câmera `muted`, crops na proporção exata do destino; clamp 25%/50%; fonte 9:16; reaplicar realinha a câmera com clipes divididos e não duplica trilha; textos intactos; resultado passa em `validateProject`.
- [ ] Implementar.

### Task 3: render e editor entendem `frame`

**Files:** `packages/render/src/plan.ts`, `packages/openreel-adapter/src/{to,from}.ts` e testes.

- [ ] Render: com `frame`, `scale=fw:fh` (pares) e `overlay=x=..:y=..`. Teste do plano e render real com ffmpeg (cor no topo e embaixo, uma trilha de áudio, mesmo volume).
- [ ] Adaptador: ida = `fitMode:"contain"`, `scale` e `position` em pixels do projeto; volta = `frame` quando o clipe base tinha (ou clipe novo fora do centro), mantendo o valor base se a diferença < 0,001. Teste: ida e volta idêntica; mover e dividir.

### Task 4: banco, corte e rotas

**Files:** `packages/db/migrations/020_channel_framing.sql`, `apps/worker/src/cutter/persist.ts`, `apps/web/lib/moments.ts`, `app/api/moments/[id]/framing/route.ts`; testes `apps/web/test/moments.test.ts`, `apps/worker/test/cut.test.ts`.

**Produces:** tabela `channel_framing(user_id, channel_login, framing jsonb)`; migração põe perfis em 120 000 e 9:16. `POST /api/moments/[id]/framing {aspect, framing?, remember?}` → `{revision}`. `GET /api/moments/[id]` ganha `layers: {crop, frame?}[]`, `source`, `framing`.

- [ ] Testes: corte novo usa o enquadramento do canal; rota valida (422), só o dono (404), lembra e aplica nos pendentes não editados do mesmo canal; alternar H→V volta o enquadramento do corte; ajuste aceita aparar >5 s para dentro e move a câmera junto; lista lê o formato do projeto.
- [ ] Implementar.

### Task 5: telas

**Files:** `components/cortes/{clip-player,clip-card}.tsx`, novo `components/cortes/framing-dialog.tsx`, novo `lib/framing-box.ts` (mover/redimensionar caixa, puro, testado), `cortes-panel.tsx`, `editor-host.tsx` (`removeCamera` ao sair de 9:16).

- [ ] Prévia em canvas desenhando `layers` de um único vídeo.
- [ ] Botões Vertical/Horizontal e Enquadrar; diálogo com "Essa live tem câmera?", caixas por mouse e teclado, prévia, "Usar também nos próximos cortes deste canal".

### Task 6: vida nos Monitores

**Files:** `apps/web/lib/monitors.ts` (`handleMonitorActivity`), `app/api/monitors/[id]/activity/route.ts`, `components/monitors/live-pulse.tsx`, `monitores-panel.tsx`, `globals.css`.

**Produces:** `GET .../activity` → `{series: number[], unit: "msgs"|"db", thumbs: string[]}` (só o dono).

- [ ] Teste da rota; gráfico sem linha de corte; corte novo = brilho, contador, miniatura e Alxinho; aguardando = Alxinho dormindo; reduzir movimento respeitado.

### Task 7: conferir e entregar

- [ ] `tsc` nos dois projetos, `vitest run`, tela real no navegador (Cortes e Monitores), um MP4 exportado com câmera.
- [ ] Atualizar `CLAUDE.md`; commit e `git push origin main`. Não publicar na VPS.
