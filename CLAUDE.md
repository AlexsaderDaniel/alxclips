# ALXclips: instruções para o Claude

SaaS em pt-BR em que o clipador cola o link de uma live da Twitch, a IA detecta momentos (chat, volume ou manual), corta o vídeo numa aba de revisão, abre o corte num editor (OpenReel em iframe) e exporta MP4. Monorepo pnpm; web em Next.js, worker e realtime em Node.

## Fluxo de git (regra do dono do projeto)

**Toda alteração do app é commitada e enviada ao GitHub (`git push origin main`) assim que o ajuste é aprovado.**

- Depois de terminar e verificar um ajuste (tsc e testes passando), faça `git add`, `git commit` e `git push` sem perguntar de novo.
- Mensagem de commit curta, em português, no estilo `feat:`, `fix:`, `docs:`.
- Se o dono pedir para desfazer ou mudar algo, faça um commit novo; não reescreva a história nem use `--force`.
- Nunca commite `.env`, chaves, tokens, nem o ID/e-mail pessoal do dono. O `.env` é local e está no `.gitignore`; só o `.env.example` vai para o repositório.
- O repositório é público: https://github.com/AlexsaderDaniel/alxclips

## Regras do produto

- Sem APIs de IA pagas. Toda chamada paga grava `cost_events`.
- O JSON do projeto (`packages/project`) é a única fonte de verdade do corte/edição.
- Tudo local primeiro (sem VPS no MVP). Remoção de conteúdo (T22) e VPS (T23) estão adiados.
- Antes de código novo, escreva o teste que falha (TDD).

## Comandos

- `pnpm --filter @alx/web dev` (site em localhost:3000), `pnpm worker`, `pnpm realtime`
- `npx --no-install tsc --noEmit -p tsconfig.json` e `-p apps/web/tsconfig.json`
- `npx --no-install vitest run` (suíte inteira; o banco de teste é `alx_test`)
- `pnpm e2e:full` (fluxo completo com Twitch falsa; feche o `next dev` antes)
- `tsx --env-file=.env scripts/seed-cortes.ts` (cortes de exemplo, depois de `pnpm seed:dev`) e `scripts/backfill-thumbs.ts`

## Cuidados no ambiente (Windows)

- Grave arquivos como UTF-8 **sem BOM**; heredocs grandes no shell falham, prefira a ferramenta Write.
- `next dev` só roda uma instância por pasta. Depois de mudar `packages/*` ou o worker, reinicie o processo correspondente (o worker não recarrega sozinho).
- **Reiniciar worker/realtime:** parar a tarefa em segundo plano NÃO mata o `tsx` (fica um processo órfão). Antes de subir de novo, encerre tudo: `Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -match 'src/main\.ts' -and $_.CommandLine -notmatch 'next|openreel|vite' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }`. Workers duplicados derrubam os monitores ("falhou 10 vezes seguidas", código 3221225794); o worker agora se recusa a iniciar se já houver outro.
- **Site em laço de recarga** (a página recarrega sem parar, o log do `next dev` mostra "Compiled in 1ms" sem parar, os scripts da página não respondem): é o cache do Turbopack velho. Pare o `next dev` (e mate os `node` com `next`/`turbopack` no comando), apague `apps/web/.next` e suba de novo.
- **Editor com a cara do ALXclips:** o nome (dicionário: "OpenReel" → "ALXclips"), a logo (`public/alx-logo.svg`) e as cores (`lib/editor-theme.ts`, que sobrescreve as variáveis de cor do editor com a paleta do `globals.css`; um teste confere que as duas são iguais) são aplicados por fora, sem alterar o OpenReel.
- **Editor em português:** o OpenReel só tem inglês, então `apps/web/lib/editor-i18n.ts` (dicionário) e `editor-translate.ts` (aplica no iframe) traduzem por fora; texto que não está no dicionário fica em inglês, é só acrescentar a linha. Nunca traduza "Render", "Export", "Collaborate", "Backup" nem "AI assist" sozinhos: a ponte esconde esses botões pelo texto em inglês. `?sem-traducao=1` na URL do editor desliga a tradução.
- **Editor mais fácil de usar (estilo CapCut):** `apps/web/lib/editor-ux.ts` (`attachUx`, por fora como o tema): abas do trilho com nome embaixo do ícone (a coluna continua com 53px, o editor calcula o arrasto dos painéis com essa largura), abas e ferramentas avançadas escondidas atrás de "⋯" / "Avançado" (`data-alx-adv`), painel "Detalhes" no inspetor vazio. As listas usam os nomes já traduzidos (aba nova do editor aparece sozinha, com o próprio nome). Passo a passo na primeira abertura: `components/editor/editor-tour.tsx` (localStorage `alx-editor-tour-v1`; botão "?" no cabeçalho reabre). **Cortar com IA** (botão do cabeçalho, `components/editor/ai-cutter.tsx` + `lib/editor-ai-tools.ts`): atalhos que abrem no inspetor as ferramentas locais do OpenReel (cortar silêncio, cortes de cena, destaques, legendas); sem IA paga. Usa os ids do OpenReel (`data-section-id`, `workspace-inspector-sections-tab-*`) e eventos de mouse simulados (o Radix só reage a pointerdown/mousedown...); se uma atualização do editor mudar esses ids, o botão avisa que não conseguiu abrir.
- **Efeitos próprios do ALXclips:** plugins do editor (shader WGSL) em `apps/web/public/alx-plugins/<id>/` (`plugin.json` + `shader.wgsl`), listados em `index.json`; a página (`lib/editor-plugins.ts`) manda ao editor na abertura (`alx:plugins`, tratado na ponte) e ele instala os que faltam ou estão em outra versão. Efeito novo: crie a pasta, acrescente o id no `index.json`; ao mudar um shader, **aumente a `version`** (senão quem já instalou não atualiza). O teste `editor-plugins.test.ts` confere manifesto e shader pelas regras do SDK (`.cache/openreel/docs/plugin-sdk.md`). Mudou a ponte (patch), recompile o editor.
- **Importar mídia no editor:** o OpenReel guarda o arquivo só na memória; a página (`editor-host.tsx` + `lib/editor-import.ts`) captura o arquivo escolhido, sobe por `POST /api/projects/[id]/assets` (limite `UPLOAD_MAX_MB`, padrão 100) e registra o asset no JSON do projeto; áudio, vídeo e imagem entram no render. O OpenReel recusa em silêncio o que chega com tipo MIME fora da lista dele (um MP3 chamado `.mpeg` vem como `video/mpeg`): `lib/media-sniff.ts` descobre o formato pelo conteúdo e entrega o arquivo corrigido, criado com o `File` do iframe (um `File` de outro contexto não passa no `instanceof` do editor). Música importada que passa do fim do vídeo é encurtada sozinha (`lib/audio-fit.ts` decide; a ponte `patches/openreel-bridge.patch` aceita `alx:trim` e aplica com desfazer; mudou a ponte, recompile o editor com `node scripts/build-openreel.mjs`; no Git Bash use `MSYS_NO_PATHCONV=1` se rodar o `vite build` na mão, senão `--base /editor/` vira um caminho do Windows). A ponte também pausa a prévia enquanto se clica ou arrasta a barra de posição e retoma ao soltar: sem isso, com o vídeo tocando, a reprodução sobrescrevia o pulo. Cortes novos saem com quadro-chave por segundo (prévia fluida no editor); para os antigos, `tsx --env-file=.env scripts/regop-cuts.ts`. Volume por segundo dos cortes antigos: `scripts/backfill-volume.ts`. Arrastar um item da biblioteca para a linha do tempo faz o Chrome entregar a miniatura JPEG como "arquivo solto" (virava uma imagem): `capturePicks` refaz o "soltar" sem arquivos quando o arrasto começou dentro do editor, e `takePick` só casa arquivo do mesmo tipo do item. Tecla Delete/Backspace com mídia da biblioteca selecionada a exclui (a ponte tira os clipes dela antes); `deletedMedia` tira a mídia excluída da lista de assets do projeto, senão ela volta na próxima abertura (os arquivos enviados continuam no armazenamento). **Proxy da prévia:** o worker guarda ao lado de cada corte uma cópia leve (até 1080p, 30 quadros/s, crf 21; em 720p a prévia ficava borrada) em `proxies/<assetId>.mp4` (`cutter/proxy.ts`, `proxyKey`); o editor carrega `/api/assets/<id>/file?proxy=1` (cai no original se não houver), e exportar/baixar usam sempre o original. Cortes antigos: `tsx --env-file=.env scripts/backfill-proxies.ts` (`--refazer` recria as existentes). Depois de mudar o worker, reinicie-o. Dicionário do editor: `editor-i18n.ts` (base + regras), `editor-i18n-extra.ts` e `editor-i18n-more-a..h.ts` (o resto, ~4.600 entradas, extraídas do código do OpenReel) e `editor-i18n-templates.ts` (frases com pedaço variável, "•" = o pedaço); nas `more-*` entrada igual à chave é descartada na montagem, no `extra` o teste pega; o nome da marca no editor ("ALX" claro + "clips" azul) é montado em `attachTheme`.
- Docker Desktop precisa estar aberto (Postgres 5433, Redis 6380, S3 RustFS 9000).
- O design de referência está em `Design/ALXclips.dc.html`; os tokens ficam em `apps/web/app/globals.css`.
