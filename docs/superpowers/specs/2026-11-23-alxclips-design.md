# ALXclips — Design do produto (Fases 0 e 1)

Data: 23/11/2026 · Estado: **aguardando aprovação** · Nome "ALXclips" é provisório.

Este documento junta o PRD (`docs/PRD.md`), a arquitetura (`docs/arquitetura.md`), custos (`docs/custos-e-admin.md`) e riscos (`docs/riscos-e-roadmap.md`) com o que foi verificado e decidido na conversa de design. Os schemas ficam em `docs/schemas/projeto.v1.schema.json` (com `exemplo-corte.v1.json`) e `docs/schema-banco.sql`.

## 1. Intenção

O clipador gasta horas vendo lives inteiras para achar 30 segundos que rendem um vídeo curto. O produto assiste no lugar dele: o usuário cola o link de uma live da Twitch, a IA monitora em tempo real e entrega cortes numa aba de revisão; cada corte abre numa linha do tempo totalmente editável e exporta MP4. Hoje o clipador junta várias ferramentas e várias assinaturas; aqui é um site e um saldo de créditos.

Primeiro público: clipadores (cortam lives de terceiros) e streamers (cortam a própria live). Brasil, pt-BR (minha decisão, ver §9).

## 2. Metas, não-metas, antimetas

**Metas.** Corte relevante minutos depois do momento, só a partir do link. Todo resultado de IA abre editável. Todo gasto pago registrado desde o primeiro dia.

**Não-metas do MVP.** Competir com o CapCut em efeitos e templates. App nativo, edição colaborativa em tempo real. Outras plataformas além da Twitch. Voz, edição por comando, legendas automáticas (Fase 2) e vídeo por roteiro (Fase 3).

**Antimetas (falha mesmo que "funcione").** O clipador descarta a maioria dos cortes e volta a assistir a live (detecção ruim). Um gasto pago sem linha em `cost_events`. Um corte que, depois de editado, exporta diferente do que a prévia mostrou. Um buffer de live de terceiros que sobrevive além do prazo definido.

## 3. Restrições

- **Stack:** Next.js, React, TypeScript, Node, PostgreSQL, Redis, S3, FFmpeg (proposta do usuário, mantida). Docker local disponível para PostgreSQL, Redis e armazenamento S3 compatível.
- **Todo resultado de IA é um projeto JSON versionado e editável**; nada é fixado até exportar; o mesmo JSON serve para prévia e render.
- **Toda chamada paga grava `cost_events`**; o painel admin lê dele.
- **Chaves e tokens só no servidor**; tokens da Twitch cifrados antes de gravar; vídeos em armazenamento privado com link assinado.

### Fatos da Twitch verificados na documentação oficial (23/11/2026)

| Pergunta | Resposta |
|---|---|
| Escopo do Create Clip | `clips:edit`, token de usuário. Clipe de 5 a 60 s de uma live em andamento. Falha se o canal desativou clipes ou limitou a seguidores/assinantes, ou se o usuário foi banido. |
| Há download oficial do arquivo? | Sim: `GET /helix/clips/downloads` (beta aberto), 100 req/min, links temporários. **Exige `editor:manage:clips` ou `channel:manage:clips`**, ou seja, dono do canal ou editor dele. Para canal de terceiros não serve. |
| Clipe a partir de VOD | `POST /helix/videos/clips`, mesmo escopo de editor. Permite janela exata (5 a 60 s). |
| Ler chat | `channel.chat.message` aceita token de **usuário** com `user:read:chat` para qualquer canal (`condition.broadcaster_user_id` + `user_id` do token). Com token de app exige `user:bot` do usuário e `channel:bot` do broadcaster. Transportes: webhook, websocket, conduit. |
| Limites de EventSub por WebSocket | Verificado em 23/11/2026 (`docs/verificacoes-twitch.md`): 3 conexões com assinaturas ativas por token de usuário e 300 assinaturas por conexão; WebSocket exige token de usuário. Reconexão (`session_reconnect`) mantém as assinaturas. |
| Rate limit | Balde de pontos, 429 ao esgotar; exemplo da documentação com 800 por minuto. Limite próprio do Create Clip: **não encontrado**. |
| API oficial para obter o vídeo de uma live ao vivo | **Não encontrada.** O modo B depende de acesso ao fluxo de vídeo fora de uma API de dados oficial. É o ponto jurídico e técnico mais frágil (§7). |

## 4. Abordagens consideradas

### 4.1 Captura (decidida pelo usuário: híbrido)

| Modo | O que é | Vantagem | Custo |
|---|---|---|---|
| B puro | buffer temporário da live, corte a partir dele | serve a todos; o editor recebe arquivo | risco jurídico total; sem API oficial de vídeo |
| **Híbrido (escolhido)** | B no beta fechado; A (clipe oficial + download oficial) para streamers que conectam o próprio canal | reduz risco onde o dono autoriza; mantém o clipador de terceiros atendido | dois caminhos de ingestão, mas ambos entregam o mesmo `asset` |
| A puro | só clipes oficiais | seguro | clipador de terceiros não recebe o arquivo, então o público principal fica sem produto |

Regra: nada do modo B sai do beta fechado sem parecer jurídico em mãos (critério de passagem da Fase 1, já no roteiro).

### 4.2 Editor (decidida pelo usuário: abordagem 3, com OpenReel)

1. Fork do OpenCut + render próprio. **Descartada:** o `opencut-classic` está arquivado desde 17/05/2026; a `main` está em reescrita completa em Rust e não aceita contribuições externas.
2. Twick. **Descartada pelo usuário** pela licença (Sustainable Use License, não aberta padrão).
3. **Escolhida: schema próprio como fonte da verdade; OpenReel como interface atrás de um adaptador; render por FFmpeg a partir do nosso JSON.**

Evidência do OpenReel (MIT, "Augustus Otu and Contributors", commit de 23/11/2026): abriu em `localhost:5173` sem erros; timeline multitrilha 9:16; `project-serializer.ts` com `exportToJson`/`importFromJson`/`validateProjectJson`, `version` 1.2.0, `minimumReaderVersion`, `capabilities`; mídia fora do JSON, por `mediaId`. Exporta só no navegador (WebCodecs/WebGPU), cerca de 125 mil linhas, escopo tipo Premiere (ACES, OCIO, multicam, VR).

Prova do render: um único `ffmpeg` fez corte de 4 s, recorte 9:16 (1080×1920), legenda temporizada e ganho de áudio em 1,2 s.

**Não verificado:** ciclo exportar e reimportar na interface; paridade visual entre prévia do navegador e render FFmpeg; custo de manutenção do OpenReel. Tarefa 1 do plano da Fase 1 (§8) e critério de saída do adaptador.

## 5. Formato do projeto (v1)

Detalhe em `docs/schemas/projeto.v1.schema.json` (JSON Schema 2020-12, validado em modo estrito com um exemplo real e três casos inválidos).

- **Tempos em milissegundos inteiros** (o OpenReel usa segundos decimais; o adaptador converte). Evita deriva de ponto flutuante entre prévia e render.
- Raiz: `schemaVersion` (maior 1 = compatível), `minReaderVersion` (leitor recusa se for menor), `revision` (salvamento otimista), `format` (9:16 ou 16:9, fps 24/25/30/60), `assets`, `tracks`, `meta`, `ext` (preservado por qualquer leitor).
- `assets` referenciam o S3 por `storageKey`, nunca por URL; guardam `origin` (`live_buffer`, `twitch_clip`, `upload`, `tts`, `ai_image`, `ai_video`) e `provenance` (canal, stream, deslocamento no VOD).
- Trilhas `video`, `audio`, `text`, `caption`; clipes `media`, `text`, `caption`. O reenquadramento 16:9 para 9:16 é o `transform.crop` normalizado (0..1).
- Todo clipe e asset leva `createdBy` (`ai`/`user`/`system`, ator e `params` da geração).
- `meta` leva origem (momento, monitor, canal), motivo, pontuação e os sinais brutos.
- Regras que o JSON Schema não expressa e o código valida: `outMs > inMs`; clipes de uma mesma trilha sem sobreposição; `assetId` existente; duração da trilha coerente.
- **Operações de edição (Fase 2)** (adicionar, aparar, mover, dividir, apagar, alterar propriedade) são lançadas como operações e não reescrevem o documento; cada passo é desfazível. O histórico fica em `project_versions`.

Mapeamento do adaptador OpenReel ↔ ALXclips (a detalhar na tarefa do adaptador): segundos ↔ ms; `mediaId` ↔ `assetId`; `Clip.inPoint/outPoint/startTime` ↔ `inMs/outMs/startMs`; `Transform.crop` ↔ `transform.crop`; `Subtitle`/`SubtitleWord` ↔ `caption.cues/words`. O que o OpenReel tem e o nosso schema não tem (efeitos, ACES, multicam…) fica desligado na interface e nunca entra no JSON.

## 6. Banco de dados

`docs/schema-banco.sql`: 22 tabelas, aplicado e testado num PostgreSQL 17 descartável. Testado: monitor ativo duplicado no mesmo canal é recusado e liberado depois de parar; `cost_events` e `credit_ledger` não aceitam UPDATE nem DELETE (trigger) nem chave de idempotência repetida; saldo e visão de custo mensal por provedor corretos; perfil com duração máxima menor que a mínima é recusado.

Pontos de projeto: o saldo é a soma do livro (`v_credit_balance`); **saldo não-negativo é regra da aplicação** (transação com trava), o banco não impede. Custo em micro-USD (`bigint`); receita em centavos + `currency` (moeda de cobrança em aberto). Chat bruto não é guardado, só janelas agregadas (`chat_windows`). O buffer do modo B tem `expires_at` por segmento. Há `takedown_requests` para o fluxo de remoção e `audit_log` para ações de admin.

## 7. Riscos que mudam o plano

1. **Captura de vídeo ao vivo (modo B).** Sem API oficial encontrada; termos da Twitch sobre captura por terceiros não verificados; republicação pelos clipadores. Mitigação: parecer jurídico antes de abrir ao público; beta fechado; aceite de termos (`users.terms_*`); fluxo de remoção; retenção curta; modo A como contingência (só para streamers).
2. **Qualidade da detecção por chat.** Só chat perde momentos de silêncio. Fase 0 mede antes de construir.
3. **Paridade prévia × render.** Mitigação: render golden-test (quadros comparados) no plano.
4. **Peso do OpenReel.** Isolado atrás do adaptador; sair dele não migra projetos.
5. **Custo por hora monitorada.** Medido no beta; não há API paga no monitoramento por chat, só servidor.

## 8. Fases e critérios

**Fase 0 — validar a detecção por chat (sem vídeo).** Um serviço conecta ao chat (EventSub por websocket com o token do usuário), grava `chat_windows` e pontua picos. A revisão é feita pelo clipador abrindo o VOD no horário do pico (link `twitch.tv/videos/<id>?t=...`), sem capturar vídeo. Passa quando a taxa de aprovação atinge a meta (sugestão: 50%) em lives reais de alguns streamers. Primeira tarefa: verificar limites de EventSub e do Create Clip.

**Fase 1 — MVP.** Login Twitch; monitoramento por link; aba Cortes em tempo real; editor (OpenReel + adaptador); exportação MP4 por FFmpeg; créditos (lançados à mão no beta) e limites por plano; painel admin com custos. Passa quando o beta fechado aprova os cortes, o custo por hora monitorada está medido e o parecer jurídico está em mãos.

Os planos detalhados (tarefas pequenas com critério de pronto) saem na etapa de planejamento, depois desta aprovação.

## 9. Decisões minhas (marcadas como proposta; corrija à vontade)

| Decisão | Por quê |
|---|---|
| Login via Twitch OAuth | ler chat exige o token do próprio usuário; é o caminho mais curto |
| Beta sem gateway de pagamento; créditos e receita lançados à mão pelo admin (RF-21) | o beta é fechado; adiar cobrança e moeda tira risco da Fase 1 |
| pt-BR como idioma e público inicial | PRD pergunta; o texto do usuário e o mercado de clipadores apontam para o Brasil |
| Nome provisório ALXclips | pasta do projeto; nome real não bloqueia nada |
| Próxima plataforma depois da Twitch fica fora do desenho; só a camada por plataforma existe | decisão adiada por falta de dado |
| Chat bruto não é guardado | privacidade e custo; a pontuação só precisa de agregados |
| Tempo em ms inteiros; custo em micro-USD | evitam erro de ponto flutuante |
| OpenReel entra como dependência isolada, não como fork | permite acompanhar ou trocar a base |
| Schema do banco com `text + CHECK` em vez de `ENUM` | evolui sem migração de tipo |

## 9b. Deixado para quem constrói (decisão técnica minha, a confirmar na tarefa)

- **Como obter o vídeo da live no modo B.** Não há API oficial; escolher a ferramenta num spike curto, atrás do portão jurídico (não expor fora do beta fechado). Critério: reconecta sozinha, mantém o buffer deslizante, descarta no prazo.
- **Fórmula da pontuação por chat.** Ponto de partida: mensagens por segundo contra a linha de base móvel do próprio canal, mais proporção de emotes e de "kkkk". Calibrada na Fase 0 com `chat_windows` e `moment_feedback`.
- **Entrega em tempo real** da aba Cortes: WebSocket com Redis pub/sub (já na stack).
- **Preço em créditos por ação** e **prazo exato do buffer**: valores iniciais definidos no plano, ajustados com o custo medido e o parecer jurídico.
- **Sessão e autenticação da aplicação** depois do login Twitch: cookie de sessão no servidor; detalhe na tarefa de auth.

## 10. Em aberto (só o usuário responde)

1. Orçamento mensal de infraestrutura e APIs do beta: define quantos monitores simultâneos por servidor.
2. Quem são os 2 a 3 clipadores/streamers da Fase 0 e do beta (e se algum é streamer que conectaria o próprio canal para o modo A).
3. Moeda e forma de cobrança depois do beta (adiado; não bloqueia as Fases 0 e 1).
4. Quem faz o parecer jurídico sobre captura (bloqueia o lançamento público, não o desenvolvimento).
