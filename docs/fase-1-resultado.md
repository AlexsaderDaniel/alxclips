# Fase 1: resultado (versão local, 24/11/2026)

Este documento diz o que está pronto, o que foi **de fato medido** e o que **só será conhecido com uma live real e o beta fechado**. Nada aqui foi inventado para parecer completo.

## Estado

A Fase 1 inteira funciona **localmente** (Docker: Postgres, Redis e S3; web, realtime e worker no PC). Ficaram de fora, por decisão do usuário (MVP local, sem portões jurídicos): **Tarefa 22** (remoção de conteúdo e retenção por pedido) e **Tarefa 23** (implantação no VPS).

| Peça | Situação |
|---|---|
| Login Twitch, sessão, painel admin | Pronto e testado. Login real com a Twitch **não** foi exercitado (só com OAuth falso e testes dos handlers). |
| Monitor por link, supervisor, limites de plano e de custo | Pronto e testado (relógio falso para tempo; processos filhos reais para morte e reinício). |
| Detecção por chat (Fase 0) | Pronta; a taxa de acerto em live real continua **a medir** (Fase 0, Tarefa 11). |
| Captura de buffer (modo B), cortador | Pronto e testado com fontes sintéticas; **`streamlink` real não instalado nem medido**. |
| Modo A (clipe oficial do próprio canal) | Pronto e testado com Helix falso, formatos conferidos na documentação oficial. Nunca rodou contra a Twitch. |
| Aba Cortes em tempo real, ajuste, aprovação | Pronto; interface funcional e sem estilo (o visual vem do protótipo do Claude Design). |
| Editor OpenReel com ponte, salvamento, versões | Pronto e verificado de ponta a ponta no navegador (`docs/verificacoes-openreel.md`). |
| Render FFmpeg e exportação com créditos | Pronto; MP4 1080x1920 com áudio gerado de ponta a ponta pelo worker. |
| Métricas e relatório de custo | Prontos (`pnpm report:costs`); sem dados reais ainda. |

## Teste de ponta a ponta com a Twitch falsa

`pnpm e2e:full`: login falso (sessão semeada), monitor a partir do link, chat com pico de risada, corte na aba Cortes, aprovação, edição (aparar o início), exportação 9:16, download, conferência da duração e da resolução, saldo de créditos e `cost_events` de `monitor_hour`, `cut_second` e `render_second`.

**Resultado (24/11/2026): passou do começo ao fim**, em cerca de 6 minutos. O corte saiu 2 min 30 s depois do monitor começar (60 s de aquecimento do detector, pico do roteiro, mais a espera do buffer), com pontuação 0,85 e motivo "risada"; a exportação ficou pronta em 7 s; o MP4 saiu em 1080x1920 com 33,00 s (esperado 33,00 s depois de aparar 2 s); o saldo caiu de 20 para 16 créditos (estimativa de 4); e o livro de custos recebeu linhas de `monitor_hour`, `cut_second` e `render_second`. O primeiro rodar falhou por duas coisas minhas (um segundo `next dev` na mesma pasta e uma asserção que exigia o motivo "pico de chat" quando o detector classificou como "risada"); ambas corrigidas.

## As cinco métricas do PRD

| Métrica | Valor medido | Observação |
|---|---|---|
| Tempo até o primeiro corte | a medir no beta | Com a Twitch falsa o primeiro corte sai após o aquecimento do detector (60 s) mais a espera do buffer. |
| Taxa de aprovação | a medir no beta | Meta de passagem: 50% (Fase 0). |
| Taxa de exportação | a medir no beta | |
| Custo por hora monitorada | a medir no beta | Hoje só há os preços iniciais de `.env.example` (`MONITOR_HOUR_COST_USD=0.01`, `RENDER_SECOND_COST_USD=0.0005`), que **não são medições**. |
| Margem bruta | a medir no beta | Câmbio fixo `FX_USD_BRL` (padrão 5): sempre uma estimativa. |

Para medir: `pnpm report:costs 30` durante o beta fechado. Consumo de CPU, rede e disco por monitor e por render: **não medidos**, dependem de uma live real (instruções em `docs/verificacoes-captura.md`).

## Checklist de passagem para abrir além do beta fechado

- [ ] O beta aprova os cortes (taxa de aprovação ≥ 50% em lives reais de vários streamers).
- [ ] Custo por hora monitorada medido (e o tamanho do VPS decidido a partir dele).
- [ ] **Parecer jurídico sobre a captura em mãos** (modo B captura transmissão de terceiros).
- [ ] Fluxo de remoção de conteúdo e termos de uso (Tarefa 22 e tela de termos, adiados).
- [ ] Implantação no VPS (Tarefa 23, adiada).
- [ ] **Escolher a licença do repositório** (hoje sem licença: o código é público mas não pode ser reutilizado; o README diz "Ainda não definida"). Decidir antes de aceitar contribuições ou abrir o projeto.

Decisão sobre abrir além do beta fechado: **não tomada**; depende dos itens acima.

## Pontos de atenção conhecidos

- `streamlink` usa o acesso de reprodução da Twitch que não é a API oficial; pode quebrar. É o risco técnico e de termos do modo B.
- Token da Twitch só é renovado por tempo; se a Twitch o revogar no meio da live o monitor cai e o supervisor o reinicia até 10 vezes antes de marcar erro (o usuário precisa entrar de novo).
- Paridade prévia/render: SSIM 0,85 na primeira medição, com a legenda em posição diferente (OpenReel só tem topo/centro/base); veja `docs/paridade-previa-render.md`.
- O editor mostra painéis de efeitos que o nosso schema não guarda; o que não tem equivalente é descartado com aviso.
- Debitar créditos por minuto de monitoramento acima do plano (`monitor_overage`) **não foi implementado**: hoje só se conta o tempo e o custo.
- Revisão final: autorrevisão do autor (não houve revisor independente).
