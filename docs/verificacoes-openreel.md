# OpenReel dentro do ALXclips: verificações (23/11/2026)

Tudo abaixo foi **observado** rodando o editor no navegador embutido, dentro da página `/app/editor/<projeto>` do Next local. O que não foi observado está marcado.

## 1. Versão fixada

- Repositório: `https://github.com/Augani/openreel-video` (MIT).
- Commit fixado: **`b358fabb45ed3e3c19a4d518b09b61660dff6bed`** ("Sync 1.1.0 ...").
- `node scripts/build-openreel.mjs [sha]` clona esse commit em `.cache/openreel`, aplica `patches/openreel-bridge.patch`, instala com `--frozen-lockfile --ignore-scripts` (nenhum script de pós-instalação de terceiros roda), compila com `vite build --base /editor/` e copia para `apps/web/public/editor/` (ignorado pelo git, ~50 MB, ~80 s de compilação). O script foi rodado do zero e funcionou.
- O patch só adiciona `apps/web/src/alx-bridge.ts` e uma linha em `main.tsx`. O OpenReel continua uma dependência isolada, não um fork.

## 2. Roda num iframe?

**Sim.** Servido pelo próprio Next (mesma origem, `/editor/index.html`), sem cabeçalhos COOP/COEP especiais: abre, decodifica a mídia, mostra miniaturas e o quadro do vídeo, e responde a edições.

- Console: só aparecem `404 /sw.js` (o OpenReel tenta registrar um service worker na raiz) e o erro de registro dele. Inofensivo.
- **Não verificado:** recursos que exigem isolamento de origem cruzada (`SharedArrayBuffer`, ffmpeg.wasm). A exportação do OpenReel (que os usaria) está desligada na nossa interface, então isso não bloqueia.
- **Não verificado:** o editor servido de uma origem diferente da página. Hoje é mesma origem (o código de origem/`source` da ponte está testado em unidade e pelo teste manual da mensagem forjada, ver §5).

## 3. O que o editor entrega com mídia carregada

Não usamos `exportToJson` (ele serializa o projeto do OpenReel com campos que não nos interessam). A ponte lê `getFullProject()` do estado do editor, troca os bytes da mídia por itens-marcadores (`isPlaceholder`) e envia o JSON limpo em `alx:change`, com atraso de 1 s depois da última edição. Medido: tempos em **segundos decimais**, `inPoint/outPoint/startTime`, `mediaId`, `transform.crop` normalizado 0 a 1, legendas em `timeline.subtitles` e textos em `textClips`. O adaptador converte tudo para o nosso projeto v1 (milissegundos inteiros).

Observado na prática: um clipe de 37,8 s dividido no editor (ferramenta de lâmina) chegou ao banco como dois clipes: o original (`c_main`, autoria `ai`, 0 a 12 s) e um clipe novo (`split-…`, autoria `user`, 12 s em diante), nenhum campo do OpenReel vazou para o JSON salvo.

## 4. O que fica escondido

A ponte esconde os botões **Export, Collaborate, Backup, AI assist e Render** do OpenReel (o render é feito pelo servidor; o salvamento é do ALXclips). Desliga também o auto-salvamento local do OpenReel e o aviso "Recover Your Work", e marca o tour de boas-vindas como visto.

**Ainda aparecem** (decisão adiada para depois da validação visual com o protótipo do Claude Design): painéis de efeitos, cor e IA dentro do inspetor. Se o usuário aplica um efeito, ele é descartado ao salvar, com um aviso (contador "N aviso(s)" na página do editor).

## 5. Ciclo exportar e reimportar

**Funciona.** `alx:load` (projeto do banco convertido pelo adaptador + URLs da mídia) → o editor carrega o projeto, baixa a mídia de `/api/assets/<id>/file` (mesma origem, só para o dono) e a encaixa nos itens marcadores pelo mesmo id (`replaceMediaAsset`) → edição → `alx:change` → adaptador → `PUT /api/projects/<id>` com `If-Match` → banco (nova revisão, versão a cada 60 s no máximo) → recarregar a página mostra a edição (dois clipes na linha do tempo).

Ao abrir, o próprio editor dispara um `change` (normaliza o projeto). A página compara o resultado com a base (ignorando a ordem das chaves) e **não grava** quando nada mudou de fato; sem isso, abrir o editor criava uma revisão por abertura.

Mensagens de outra origem ou de outra janela que não o iframe são ignoradas (teste unitário `trustedEditorMessage`; teste manual: uma mensagem `alx:load` postada pela própria janela do editor não alterou o projeto).

## Limitações conhecidas desta versão

- Estilos de legenda e de texto, fades e velocidade editados na interface do OpenReel **não** voltam para o projeto (o adaptador mantém o estilo do base). Posição, tempo, texto e recorte voltam.
- Corte (`crop`) arrastado no editor volta para `transform.crop`; escala, rotação e posição livres não existem no nosso schema e são descartados.
- A prévia do editor e o render do servidor são motores diferentes; a medição de paridade está em `docs/paridade-previa-render.md` (Tarefa 17).
