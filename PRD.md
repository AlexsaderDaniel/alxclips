# PRD — Editor de vídeo com IA para clipadores de live

Nov 23, 2026 · @ALXclips

Plataforma web em que o clipador cola o link de uma live, a IA monitora em tempo real e entrega cortes prontos para revisar, editar e exportar numa linha do tempo.

## Visão e problema

O clipador gasta horas assistindo a lives inteiras para achar 30 segundos que rendem um vídeo curto; o produto assiste no lugar dele e entrega os melhores momentos já cortados e editáveis.

Hoje ele junta várias ferramentas (acompanhar a live, cortar, editar, gerar voz e legenda) e paga várias assinaturas. A proposta é reunir tudo em um site, com um saldo único de créditos.

O CapCut já oferece voz de IA, clonagem de voz, auto-cut e roteiro para vídeo ([CapCut](https://www.capcut.com/tools/text-to-speech), [análise do CapCut AI](https://fluxnote.io/guides/capcut-ai-video-generator-review)). Por isso o diferencial não é "ter IA", e sim três coisas: monitorar a live a partir do link e cortar sozinho, gerar vídeo no estilo que o cliente pedir, e deixar tudo que a IA fez editável.

## Público e jornada

O primeiro cliente é o clipador, que corta lives de terceiros para publicar em Shorts, Reels e TikTok; o streamer que corta a própria live usa o mesmo fluxo. Editores e empresas ficam para depois de validar este público.

Jornada principal (proposta):

1. O usuário cola o link da live; o monitoramento começa na hora, sem outra configuração obrigatória.
2. Opcional: escolhe o perfil de corte (tipos de momento, sensibilidade, duração, formato vertical ou horizontal).
3. Os cortes aparecem em tempo real na aba **Cortes**, cada um com pontuação e o motivo (pico de chat, risada, susto).
4. Ele revisa: aprova, descarta ou ajusta início e fim.
5. Abre o corte no editor de linha do tempo e ajusta legenda, enquadramento, texto e voz.
6. Exporta o vídeo em MP4.

## Metas, não-metas e métricas

O MVP vence se o clipador aprovar a maior parte dos cortes sugeridos sem custo de infraestrutura que destrua a margem.

**Metas**

- Cortes relevantes minutos depois do momento acontecer, a partir apenas do link da live.
- Tudo que a IA gera abre editável: corte, legenda, voz e linha do tempo.
- Custo de cada geração registrado e visível no painel admin.

**Não-metas do MVP**

- Competir com o CapCut em efeitos, templates e edição manual avançada.
- App móvel nativo e edição colaborativa em tempo real.
- Suportar todas as plataformas de live; o MVP começa pela Twitch.

**Métricas** (metas numéricas a calibrar no beta)

| Métrica | Como mede | Por que importa |
| --- | --- | --- |
| Tempo até o primeiro corte | do link colado ao primeiro corte disponível | prova que o monitoramento funciona |
| Taxa de aprovação | cortes aprovados ÷ cortes sugeridos | mede a qualidade da detecção |
| Taxa de exportação | cortes exportados ÷ cortes aprovados | mede se o editor entrega valor |
| Custo por hora monitorada | custo de infra e APIs ÷ horas de live | define o preço em créditos |
| Margem bruta por usuário | receita − custo variável por uso | diz se o modelo de créditos se sustenta |

## Escopo por ferramenta

As cinco ferramentas entram no produto, mas em fases: o MVP entrega monitoramento de lives, editor editável e painel de custos, porque é onde está o diferencial e o menor risco de custo. A ordem é minha proposta.

| Ferramenta | O que faz | O que o usuário pode editar | Fase |
| --- | --- | --- | --- |
| Monitoramento de lives | Recebe o link, monitora em tempo real e recorta momentos (risada, susto, hype) numa aba de revisão | início e fim do corte, legenda, enquadramento, descarte | 1 |
| Editor de linha do tempo | Abre qualquer corte ou projeto em trilhas de vídeo, áudio, texto e legenda; exporta MP4 | tudo | 1 |
| Painel administrativo | Receita do mês, custo de APIs de IA e VPS, saldo a pagar, uso por cliente | — | 1 |
| Texto para voz | Narra roteiro com vozes naturais (ElevenLabs e Gemini TTS), com velocidade, entonação e pausas ajustáveis | texto, voz, ritmo, trechos regravados | 2 |
| Edição por comando | O usuário pede por texto ou voz ("corta os silêncios", "legenda em amarelo") e a IA altera a linha do tempo | qualquer alteração pode ser desfeita ou refeita à mão | 2 |
| Vídeo por roteiro | Gera vídeo a partir do roteiro no estilo pedido (3D, ilustração, canal dark) | cenas, imagens, textos, voz, ordem | 3 |

Principio que une as ferramentas: a IA nunca devolve um vídeo final, ela devolve um projeto na linha do tempo. A aba Arquitetura descreve o formato.
