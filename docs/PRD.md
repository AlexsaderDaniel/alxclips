# PRD — Editor de vídeo com IA para clipadores de live

Data: 23/11/2026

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

As seis frentes abaixo entram no produto, mas em fases: o MVP entrega monitoramento de lives, editor editável e painel de custos, porque é onde está o diferencial e o menor risco de custo. A ordem é minha proposta.

| Ferramenta | O que faz | O que o usuário pode editar | Fase |
| --- | --- | --- | --- |
| Monitoramento de lives | Recebe o link, monitora em tempo real e recorta momentos (risada, susto, hype) numa aba de revisão | início e fim do corte, legenda, enquadramento, descarte | 1 |
| Editor de linha do tempo | Abre qualquer corte ou projeto em trilhas de vídeo, áudio, texto e legenda; exporta MP4 | tudo | 1 |
| Painel administrativo | Receita do mês, custo de APIs de IA e VPS, saldo a pagar, uso por cliente | — | 1 |
| Texto para voz | Narra roteiro com vozes naturais (ElevenLabs e Gemini TTS), com velocidade, entonação e pausas ajustáveis | texto, voz, ritmo, trechos regravados | 2 |
| Edição por comando | O usuário pede por texto ou voz ("corta os silêncios", "legenda em amarelo") e a IA altera a linha do tempo | qualquer alteração pode ser desfeita ou refeita à mão | 2 |
| Vídeo por roteiro | Gera vídeo a partir do roteiro no estilo pedido (3D, ilustração, canal dark) | cenas, imagens, textos, voz, ordem | 3 |

Princípio que une as ferramentas: a IA nunca devolve um vídeo final, ela devolve um projeto na linha do tempo. O arquivo `arquitetura.md` descreve o formato.

## Requisitos funcionais

São 21 requisitos; os 15 da fase 1 formam o MVP.

| ID | Requisito | Fase | Prioridade |
| --- | --- | --- | --- |
| RF-01 | Colar o link de uma live (Twitch no MVP) e iniciar o monitoramento na hora | 1 | Alta |
| RF-02 | Validar o link e o estado da live; avisar se estiver offline e retomar quando entrar no ar | 1 | Alta |
| RF-03 | Ler o chat em tempo real, detectar picos de atividade e pontuar cada momento | 1 | Alta |
| RF-04 | Manter um buffer deslizante da live e cortar o trecho de antes e depois do pico | 1 | Alta |
| RF-05 | Perfil de corte: tipos de momento, sensibilidade, duração mínima e máxima, formato 9:16 ou 16:9 | 1 | Média |
| RF-06 | Aba Cortes em tempo real com prévia, pontuação e motivo; aprovar, descartar ou ajustar início e fim | 1 | Alta |
| RF-07 | Detectar risada e grito no áudio e combinar com o chat na pontuação | 2 | Média |
| RF-08 | Transcrição da fala e legendas automáticas nos cortes | 2 | Média |
| RF-09 | Linha do tempo multitrilha (vídeo, áudio, texto, legenda) com cortar, dividir, mover, desfazer e refazer | 1 | Alta |
| RF-10 | Todo resultado de IA é salvo como projeto editável; nada é fixado no vídeo até exportar | 1 | Alta |
| RF-11 | Exportar MP4 em 9:16 e 16:9, com render no servidor | 1 | Alta |
| RF-12 | Salvamento automático e histórico de versões do projeto | 1 | Média |
| RF-13 | Gerar voz a partir de texto com ElevenLabs e Gemini TTS; escolher voz, velocidade, entonação e pausas | 2 | Alta |
| RF-14 | Regravar só um trecho da narração sem refazer o resto | 2 | Média |
| RF-15 | Editar por comando de texto ou voz; a IA propõe alterações na linha do tempo e o usuário aceita ou desfaz | 2 | Alta |
| RF-16 | Gerar vídeo a partir de roteiro no estilo pedido (3D, ilustração), com imagens de referência | 3 | Alta |
| RF-17 | Cadastro, login e saldo de créditos, com estimativa de custo antes de cada geração | 1 | Alta |
| RF-18 | Limites por plano: monitoramentos simultâneos, horas monitoradas e armazenamento | 1 | Alta |
| RF-19 | Painel admin: receita do mês, custo de APIs de IA e VPS por provedor e saldo a pagar | 1 | Alta |
| RF-20 | Alertas de custo por provedor e por cliente, com pausa automática ao estourar o limite | 1 | Média |
| RF-21 | Gestão de usuários: ajustar créditos, suspender conta, ver uso | 1 | Média |

## Requisitos não funcionais

O que mais pesa é o custo por geração e a confiabilidade do monitoramento, porque uma live dura horas e um corte perdido não volta.

- **Latência:** o corte deve aparecer na aba Cortes poucos minutos depois do pico; a meta numérica sai da medição no beta.
- **Confiabilidade:** cada live roda em um worker isolado, reconecta sozinho se a conexão cair e continua de onde parou; jobs de render e de IA são repetíveis sem duplicar cobrança.
- **Escala:** o número de monitoramentos simultâneos por servidor é limitado e medido; o plano do cliente limita quantas lives ele monitora ao mesmo tempo.
- **Custo:** nenhuma chamada de IA paga acontece sem checar o saldo e registrar o custo real no livro de custos.
- **Segurança:** chaves de API ficam só no servidor; vídeos em armazenamento privado com link assinado; cada cliente vê apenas os próprios projetos.
- **Retenção:** o buffer da live é descartado em pouco tempo se não virar corte; o prazo exato é definido com a análise legal.
- **Edição:** o formato do projeto é versionado, para que projetos antigos continuem abrindo quando o editor evoluir.

## Perguntas em aberto

A primeira decide a arquitetura de captura e o risco legal; as demais ajustam preço e prioridade.

- [ ] O produto pode guardar uma cópia temporária do vídeo de lives de terceiros para cortar, ou deve usar apenas os clipes que a própria plataforma cria? A resposta muda o editor e o risco jurídico (ver `riscos-e-roadmap.md`).
- [ ] Depois da Twitch, qual plataforma entra primeiro: YouTube Live ou Kick?
- [ ] Cobrança por créditos, por assinatura ou os dois? Em reais? Com Pix e cartão?
- [ ] O público inicial é brasileiro? Isso define idioma das vozes, gírias e emotes do chat ("kkkk") que a detecção precisa reconhecer.
- [ ] Qual o orçamento mensal de infraestrutura e APIs para o beta?
- [ ] Nome do produto.
