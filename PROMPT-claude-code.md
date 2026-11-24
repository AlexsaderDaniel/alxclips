# Prompt para o Claude Code — front end do ALXclips

Cole tudo abaixo no Claude Code, na raiz do repositório. Deixe `ALXclips.dc.html` (o protótipo) na pasta do projeto: ele é a referência visual e de comportamento.

---

## Tarefa

Implemente o **front end** do ALXclips em **Next.js (App Router) + React + TypeScript**, fiel ao protótipo `ALXclips.dc.html`. Abra o arquivo no navegador e leia o código antes de começar: cada tela, estado, texto e cor está lá. Em caso de dúvida, o protótipo manda.

Escopo: só interface. Sem back-end, sem pagamento real, sem login real. Use **dados de exemplo fixos** (mocks) atrás de uma camada de dados simples (`src/lib/mock/*`), para trocar por API depois sem mexer nos componentes.

## O produto

SaaS em **português do Brasil**, desktop-first (1440×900, funciona até 1024 px). O clipador cola o link de uma live da Twitch, a IA monitora o chat e entrega **cortes** prontos, cada um com **pontuação 0–100** e **motivo** (Pico de chat, Risada). Ele aprova, descarta ou ajusta, abre no **editor de linha do tempo** e **exporta em MP4**. Tudo roda num saldo de **créditos**, e cada **plano** renova uma quantidade por mês.

Princípio de design: **a IA nunca entrega um vídeo final, entrega um projeto editável.** Sempre deixe claro o que é da IA (selo "IA") e o que o usuário mexeu (selo "Você"). Nada parece fixo antes de exportar.

Termos fixos: **corte, live, pico, monitor, créditos**. Tom direto e amigável. Nunca mostre mensagens reais de pessoas; canais de exemplo são fictícios (`gaulesa_fake`, `mestre_do_pix`, `nina_plays_br`).

## Stack e convenções

- Next.js 14+ (App Router), TypeScript `strict`, React 18.
- **Tailwind CSS** com os tokens abaixo em `tailwind.config.ts` e variáveis CSS em `globals.css`. Não use valores soltos de cor no JSX.
- Fontes via `next/font/google`: **Bricolage Grotesque** (títulos e números grandes), **Hanken Grotesk** (interface), **JetBrains Mono** (tempos, atalhos, valores).
- Estado: `useReducer`/Context para o que é global (créditos, plano, monitores, cortes, projeto aberto no editor). Sem biblioteca de estado externa por enquanto.
- Ícones: SVG inline simples ou `lucide-react`. Nada de emoji.
- Acessibilidade: foco visível em tudo que é interativo (anel azul 2 px, offset 2 px), contraste AA, `role`/`aria-*` em switches, sliders, diálogos e abas.
- Componentes pequenos, em arquivos separados, com props tipadas. Sem lógica de negócio dentro de componentes de apresentação.

## Design tokens

**Cores (tema escuro, único por enquanto)**

| Token | Valor | Uso |
|---|---|---|
| `bg` | `#0a0a0b` | fundo do app |
| `bg-side` | `#0e0e10` | painel lateral de lista |
| `surface` | `#141416` | cartões, sidebar |
| `surface-2` | `#1c1c20` | campos, itens dentro de cartão |
| `surface-3` | `#27272c` | botão secundário, hover |
| `line` | `#2c2c32` | bordas, divisórias |
| `line-2` | `#45454d` | bordas fortes, botão contornado |
| `text` | `#f5f6f8` | texto principal |
| `text-2` | `#b4b6bf` | texto secundário |
| `text-3` | `#8f929d` | texto de apoio |
| `accent` | `#2f5bff` | azul royal: ação principal, foco, seleção |
| `accent-hover` | `#4067ff` | hover do acento |
| `accent-soft` | `#8fa8ff` | texto/ícone de acento sobre fundo escuro |
| `accent-tint` | `rgba(47,91,255,.12–.2)` | fundos de destaque |
| `success` | `#5fd38d` (texto `#7ee3a6`) | aprovado, saudável, monitorando |
| `warning` | `#f2c14e` (texto `#f6d78a`) | aguardando, perto do limite |
| `danger` | `#ff6464` (texto `#ff9a9a`) | erro, descartar, margem negativa |

Regra: o azul é a **única** cor de marca. Verde, amarelo e vermelho são só semânticos (status). Selo **IA** = branco 10% de opacidade com texto `#d6d8de`; selo **Você** = `accent-tint` com texto `accent-soft`. Chip **Pico de chat** = azul; chip **Risada** = cinza.

**Tipografia**: títulos de tela 32–36 px Bricolage 800, tracking −0.025em; números grandes (saldo, preço) 44–92 px Bricolage 800; corpo 14 px Hanken; apoio 12–13 px; tempos e atalhos JetBrains Mono 11–13 px. Use `font-variant-numeric: tabular-nums` em todo o app.

**Espaçamento**: escala de 4 px (4, 8, 12, 16, 20, 24, 32, 40). Padding de cartão 18–24 px. Gap de grades 16–18 px.

**Raios**: botão/campo 9–12 px; cartão 14–22 px; pílula/chip/avatar 999 px; miniatura de corte 9 px.

**Sombras**: modal `0 30px 90px rgba(0,0,0,.7)`; menu/popover `0 18px 50px rgba(0,0,0,.6)`; player `0 18px 50px rgba(0,0,0,.5)`. Overlay de modal `rgba(4,4,5,.7)` + `backdrop-blur 4px`.

**Layout**: sidebar fixa 216 px; barra superior 56 px (título da tela à esquerda; saldo de créditos e avatar à direita). Conteúdo centralizado com `max-width` 1040–1160 px.

**Movimento**: entrada de corte novo `translateY(-14px) → 0`, 0.4 s; cartões `translateY(8px)`, 0.25 s; pulso verde no ponto "Monitorando". Nada que atrase a revisão rápida.

## Componentes reutilizáveis (crie nesta ordem)

1. `Button` (primary azul, secondary, outline, danger, success; tamanhos sm/md), `IconButton`, `Kbd` (tecla de atalho).
2. `Chip` / `Badge`: `ReasonChip` (Pico de chat, Risada), `OriginBadge` (**IA** / **Você**), `StatusChip` (monitor: aguardando, monitorando, pausado, erro, cada um com cor + ícone/glifo distinto), `PlanBadge`.
3. `Modal` (diálogo com foco preso, Esc fecha), `Toast` (com ação "Desfazer"), `Switch`, `Slider`, `Stepper` (− valor +), `Segmented`, `Tabs`.
4. `AppShell` (sidebar + topbar + saldo + menu da conta), `AdminShell` (mesma estrutura, selo "Admin · restrito" e "← Voltar ao app").
5. `ClipCard`: miniatura 9:16 gerada (gradiente azul/cinza abstrato) com duração, pontuação grande com barra (verde ≥80, amarelo ≥60, cinza abaixo), `ReasonChip`, canal, "há 2 min", estado "Expirado".
6. `ClipPlayer`: quadro 9:16, legenda sobreposta, barra de progresso, tempo atual/total, play/pause no clique.
7. `TrimStrip` (**faixa de ajuste**): barras do chat, duas alças (início e fim) arrastáveis por pointer e por teclado (←/→ = 0,5 s), podem passar até **5 s para fora** do corte; o trecho extra aparece esmaecido; mostra início/fim/duração; botão Restaurar.
8. `ChatChart`: mini-gráfico de mensagens por segundo (SVG), linha de base tracejada, pico marcado, região do corte realçada, playhead.
9. `Timeline` + `TimelineTrack` + `TimelineClip`: 4 trilhas (Vídeo, Áudio, Texto, Legenda), régua com ticks, playhead, zoom (px/s), arrastar clipe, aparar nas bordas, dividir (`S`), excluir (`Del`). Cada `TimelineClip` mostra `OriginBadge`; qualquer edição troca IA → Você.
10. `Inspector`: campos por tipo de clipe (vídeo: posição X/Y, zoom, volume, fades; áudio: volume, fades; texto/legenda: texto, cor, posição, tamanho; legenda: fonte e contorno globais).
11. `CropFrame`: retângulo 9:16 arrastável sobre o vídeo original 16:9 (reenquadramento), alimenta a prévia vertical.
12. `ExportDialog`: estados `confirm | progress | done | nocredit | fail`.
13. `PlanCard`, `PlanCompareTable`, `PlanChangeDialog`.
14. `DonutProgress` (anel de progresso SVG com anel de previsão mais claro atrás), `KpiCard`, `DataTable`, `UsageBar`.

## Telas (rotas)

Menu do app: **Monitores · Cortes · Projetos · Perfil de corte · Créditos · Planos**. Admin separado.

- `/entrar` — frase "Cole a live. A gente acha os melhores momentos.", um botão **Entrar com Twitch** (só navega para `/monitores`). Coluna direita com miniaturas abstratas inclinadas.
- `/monitores` (inicial) — campo grande "Cole o link da live" + **Monitorar** (Enter também). Valida `twitch.tv/canal` ou só o nome do canal. Cartões de monitor: canal, status, cortes na sessão, **Ver cortes**, **Parar**. Lista "Parados" com Retomar / Tentar de novo. Indicador "N de {limite do plano} monitores em uso". Estados: **vazio** (primeira vez), **link inválido** ("Esse link não é de um canal da Twitch…"), **limite atingido** (com botão **Fazer upgrade** que leva a `/planos`).
- `/cortes` (a mais importante, pensada para teclado) — abas Pendentes/Aprovados/Descartados com contagem; lista à esquerda (372 px) e painel à direita com player, `ChatChart` ("por que a IA escolheu isso"), `TrimStrip` e ações **Aprovar** (`A`), **Descartar** (`D`), **Abrir no editor**. `J`/`K` navegam, `Espaço` reproduz, atalhos visíveis na tela. Aprovar/descartar avança sozinho para o próximo e mostra toast com **Desfazer**. Novo corte entra no topo com animação e contador "N novos". Estados: **lista vazia** ("Nada por aqui ainda. Estamos de olho no chat."), **carregando prévia** (shimmer), **expirado** ("Esse trecho já saiu do buffer", sem Aprovar).
- `/perfil-de-corte` — tipos de momento (Pico de chat ligado; Risada e Grito com selo "em breve", desativados), sensibilidade (slider "Menos cortes, mais certeiros" ↔ "Mais cortes"), steppers (duração mín./máx., margem antes/depois do pico, intervalo mínimo), formato 9:16/16:9. Painel lateral com **prévia do efeito** ("cerca de N cortes por hora", cortes numa live de 4 h, tempo de revisão) recalculado em tempo real.
- `/editor/[id]` — barra superior (← Cortes, nome editável, "Salvo há 2 s" / "Salvando…", desfazer/refazer, **Histórico de versões** com "Restaurar versão da IA", chip de origem "Pico de chat · pontuação 82 · @canal", **Exportar**); esquerda: mídia/texto/legendas; centro: original 16:9 com `CropFrame` + prévia 9:16 + controles de reprodução; direita: `Inspector`; embaixo: `Timeline`. Desfazer/refazer com histórico real (Ctrl+Z / Ctrl+Shift+Z). Atalhos: Espaço, `S`, `Del`.
- **Exportar** (modal sobre o editor) — formato 9:16/16:9, "Esta exportação consome ≈ 4 créditos. Seu saldo: N", progresso com etapas, **Pronto** com **Baixar MP4**, **Créditos insuficientes** (com ação), **Falha** ("Devolvemos seus créditos") com Tentar de novo. Ao concluir, desconta 4 créditos e lança no extrato.
- `/projetos` — grade com miniatura, nome, `@canal · data`, situação (Rascunho/Exportado), busca por nome ou canal, ordenação (mais recentes, nome, situação). Clicar abre o editor.
- `/creditos` — saldo grande, uso do plano (horas monitoradas, armazenamento, renovação), aviso com botão **Mudar de plano**, **extrato** (data, lançamento, valor com sinal, saldo corrente).
- `/planos` — 6 planos, chave Mensal/Anual (−20%), cartões com "Seu plano" e "Mais popular", tabela comparativa, modal de troca. **Upgrade** vale na hora e soma a diferença de créditos (lançamento "Troca de plano" no extrato); **downgrade** é agendado para o fim do ciclo, com opção de cancelar. Pagamento só simulado; rodapé: "Valores fictícios para o protótipo".
- `/admin/*` — telas admin, cada uma responde **uma pergunta** (veja abaixo). Custos em **US$**, receita em **R$**, câmbio estimado R$ 5,40; marque "est." onde for estimativa.

### Planos (valores fictícios, em R$/mês)

| Plano | Preço | Créditos/mês | Monitores | Horas/mês | Armazen. | Exportação | Buffer | Histórico | Assentos | Suporte |
|---|---|---|---|---|---|---|---|---|---|---|
| Free | 0 | 20 | 1 | 3 | 1 GB | 720p + marca d'água | 10 min | 3 dias | 1 | Comunidade |
| Starter | 29 | 100 | 1 | 30 | 5 GB | 1080p | 30 min | 30 dias | 1 | E-mail |
| Pro | 79 | 300 | 2 | 100 | 20 GB | 1080p | 30 min | 90 dias | 1 | E-mail |
| Editor | 149 | 700 | 3 | 200 | 60 GB | 1080p | 60 min | 1 ano | 1 | Prioritário |
| Studio | 299 | 1.600 | 6 | 400 | 150 GB | 4K | 60 min | 1 ano | 3 | Prioritário |
| Business | 699 | 4.500 | 15 | 1.000 | 500 GB | 4K | 120 min | Ilimitado | 10 | Dedicado |

Editor por plano: Free "Aparar e legendar"; Starter "Aparar, legenda e texto"; Pro "Linha do tempo completa"; Editor, Studio e Business "Completo + estilos salvos". Plano anual = 20% de desconto. Acima das horas do plano, cada hora monitorada custa 1 crédito. Créditos do plano renovam todo mês e não acumulam. Usuário de exemplo: plano **Pro**, saldo **142**.

Tudo que depende do plano (limite de monitores, barras de uso, texto do aviso de créditos, selo na sidebar) deve ler do plano atual, nunca de constantes espalhadas.

### Admin (6 telas)

1. **Painel financeiro** — "Estamos ganhando dinheiro e quanto vou pagar até o fim do mês?" KPIs de receita (R$), custo total (US$, est.) e margem, cada um com variação vs. mês anterior; gráfico de barras diário receita × custo; abaixo, seção **A pagar este mês** com gasto acumulado, previsão até 30 nov (est.), provedores acima do limite, e **um `DonutProgress` por provedor** (voz, vídeo por IA, VPS, armazenamento): anel sólido = acumulado/limite, anel claro = previsão, selo "Dentro do limite / Perto do limite / Vai estourar". Cabeçalhos dos cartões com altura fixa e rodapé alinhado ao fim para os anéis ficarem na mesma linha.
2. **Uso por cliente** — tabela com horas, cortes, exportações, custo (est., US$), receita (R$), margem; **margem negativa em vermelho** (fundo e barra lateral); ordenada da pior para a melhor.
3. **Monitores ao vivo** — KPIs (lives agora, saudáveis, atenção, cortes/h médio) + tabela de workers (saúde, último sinal, cortes/h, falhas 24 h, carga).
4. **Jobs e filas** — filas Render/Transcrição/Detecção (pendentes, rodando, falhos) + tabela de jobs com estado, tentativas, idade e **Tentar de novo** nos falhos (reenfileira e atualiza as contagens).
5. **Usuários e créditos** — lista com plano, saldo e status; **Ajustar créditos** (modal com atalhos −10, +10, +50, +100 e novo saldo), **Suspender/Reativar**; painel lateral com histórico do usuário selecionado.
6. **Alertas e limites** — limite mensal por provedor e por cliente (− valor +), cada um com **Alertar** ou **Pausar automaticamente**; botão Salvar limites.

## Dados de exemplo

Mocks consistentes entre telas: 19 cortes de exemplo (12 pendentes, 4 aprovados, 3 descartados; um deles expirado) com pontuação, motivo, duração, série de mensagens por segundo e pico; 4 monitores (Monitorando há 1h 24min, Aguardando entrar no ar, Pausado, Erro de conexão); extrato com +100 "Ajuste do administrador", −4 "Exportação", −1 "Monitoramento excedente". Miniaturas e cenas de vídeo são **gradientes abstratos em tons de azul e cinza**, nunca imagens de pessoas. Um intervalo simulado (ex.: 7 s depois de abrir `/cortes`) injeta um corte novo para demonstrar a animação.

## Ordem de trabalho sugerida

1. Setup (Next, Tailwind, fontes, tokens, `AppShell`) + `Button`, `Chip`, `Modal`, `Toast`.
2. Mocks e tipos (`Plan`, `Clip`, `Monitor`, `Project`, `LedgerEntry`, `TimelineClip`).
3. `/entrar`, `/monitores`, `/cortes` (com teclado e `TrimStrip`).
4. `/perfil-de-corte`, `/projetos`, `/creditos`, `/planos`.
5. `/editor/[id]` e `ExportDialog` (a parte mais densa: faça `Timeline` e `Inspector` antes do resto).
6. Admin.
7. Passada final: foco visível, contraste, navegação só por teclado em `/cortes`, estados vazio/erro/limite de cada tela.

## Fora de escopo

Pagamento real, cadastro por e-mail, termos de uso, vídeo gerado por IA, voz, edição por comando, outras plataformas além da Twitch, tema claro. "Em breve" aparece só onde indicado.

## Como responder

Ao terminar cada etapa, liste o que foi feito e o que ficou pendente. Se uma decisão sua contrariar este documento ou o protótipo, explique em **uma linha** o motivo em vez de mudar em silêncio.
