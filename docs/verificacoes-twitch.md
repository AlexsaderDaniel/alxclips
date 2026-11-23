# Verificações da Twitch (documentação oficial)

Verificado em **23/11/2026** em dev.twitch.tv. Onde a documentação não diz, está escrito `NÃO ENCONTRADO`; nada foi inferido como fato. Suposições do projeto aparecem como **Suposição** e precisam de teste.

## (a) EventSub por WebSocket
Fonte: https://dev.twitch.tv/docs/eventsub/handling-websocket-events/

- URL: `wss://eventsub.wss.twitch.tv/ws`.
- Tipos de mensagem (`metadata.message_type`): `session_welcome`, `session_keepalive`, `notification`, `session_reconnect`, `revocation`. Metadados: `message_id`, `message_type`, `message_timestamp` (e `subscription_type`/`subscription_version` em alguns tipos).
- `keepalive_timeout_seconds`: inteiro entre **10 e 600**. O valor padrão não é dado como número fixo (o exemplo usa 10). Se nada chegar nesse tempo, a documentação manda considerar a conexão perdida, **reconectar e reassinar**.
- Depois do `session_welcome`, a assinatura precisa ser criada em **10 s**, senão a conexão fecha (código 4003).
- `session_reconnect`: a nova conexão **mantém as mesmas assinaturas** da antiga; são **30 s** para conectar na nova URL e fechar a antiga (código 4004 se estourar).
- Códigos de fechamento: 4000 erro interno; 4001 cliente enviou tráfego (só `pong` é permitido); 4002 falhou no ping-pong; 4003 conexão sem uso; 4004 prazo de reconexão vencido; 4005 timeout de rede; 4006 erro de rede; 4007 URL de reconexão inválida.
- Mensagens duplicadas: `NÃO ENCONTRADO` nesta página. **Suposição:** deduplicar por `message_id` (decisão defensiva do projeto).

## (b) Limites de assinatura
Fonte: https://dev.twitch.tv/docs/eventsub/manage-subscriptions/

- Máximo de **3 conexões WebSocket com assinaturas ativas por token de usuário** (tupla client id + user id).
- Máximo de **300 assinaturas ativas por conexão** WebSocket.
- `max_total_cost`: a página diz "10,000" para assinaturas em geral e "10" no conjunto de assinaturas ao usar WebSockets (texto literal da página, não conferi o contexto exato).
- Custo: assinaturas que exigem autorização do usuário ao aplicativo (ex.: `channel.subscribe`) custam **0**. Assinaturas que pedem um usuário sem exigir autorização dele (ex.: `stream.online`) custam 1, ou 0 se esse usuário autorizou o aplicativo.
- WebSocket: **só token de usuário** (token de app falha ao assinar).
- Custo específico do `channel.chat.message`: `NÃO ENCONTRADO`. **Suposição:** como exige o escopo `user:read:chat` do usuário, o custo é 0; testar com a primeira conexão real.

## (c) Limite de taxa da API (Helix)
Fonte: https://dev.twitch.tv/docs/api/guide/

- Balde de pontos por aplicativo; esgotou em 1 minuto → **HTTP 429**. O exemplo da página mostra `Ratelimit-Limit: 800`.
- Cabeçalhos: `Ratelimit-Limit`, `Ratelimit-Remaining`, `Ratelimit-Reset` (este último é epoch em segundos, conforme o exemplo).
- Limite próprio do **Create Clip**: `NÃO ENCONTRADO`. (O Get Clips Download tem 100 req/min, conforme a referência de Clips.)

## (d) Endpoints Helix usados na Fase 0
Fontes: https://dev.twitch.tv/docs/api/reference/users, /streams, /videos

- `GET https://api.twitch.tv/helix/users` — token de usuário ou de app; parâmetros `id` e `login` (repetíveis, **máx. 100** no total); sem parâmetros e com token de usuário devolve o dono do token. Campos: `id`, `login`, `display_name`, `broadcaster_type`, `created_at`.
- `GET https://api.twitch.tv/helix/streams` — parâmetros `user_id` (**máx. 100**), `user_login`, `type`, `first`; campos `id`, `user_id`, `user_login`, `type`, `started_at`. Devolve só quem está no ar. O corpo para canal offline **não é descrito**; **Suposição:** `data: []`.
- `GET https://api.twitch.tv/helix/videos` — parâmetros `id`, `user_id`, `game_id`, `type` (`all`, `archive`, `highlight`, `upload`), `first`, `sort`; campos `id`, `stream_id`, `user_id`, `created_at`, `published_at`, `url`, `duration`, `type`. Se o VOD da live em andamento já aparece durante a transmissão: `NÃO ENCONTRADO`. **Suposição:** o relatório da Tarefa 10 roda depois da live.

## (e) OAuth
Fontes: https://dev.twitch.tv/docs/authentication/getting-tokens-oauth/ e /refresh-tokens/

- Autorização: `https://id.twitch.tv/oauth2/authorize` com `client_id`, `redirect_uri`, `response_type=code`, `scope` (separado por espaço), `state`, `force_verify`.
- Troca do código: `POST https://id.twitch.tv/oauth2/token`, corpo `x-www-form-urlencoded` com `client_id`, `client_secret`, `code`, `grant_type=authorization_code`, `redirect_uri`. Resposta: `access_token`, `expires_in`, `refresh_token`, `scope`, `token_type`.
- Renovação: `POST https://id.twitch.tv/oauth2/token` com `grant_type=refresh_token`, `refresh_token`, `client_id`, `client_secret`. Resposta: `access_token`, `expires_in`, `refresh_token`, `scope`, `token_type`. Falha com **401** se o refresh token não vale mais; nesse caso, pedir consentimento de novo.
- Duração: `expires_in` em segundos (o valor não é fixo na página). Refresh tokens normalmente não expiram; os de clientes do tipo **Public** expiram em **30 dias**.
- Endpoint de validação: `/validate` (host `id.twitch.tv/oauth2/validate`).

## (f) Chat em modos restritos (só emotes, só assinantes, seguidores)
`NÃO VERIFICADO` nesta rodada. **Suposição:** o chat de leitura segue entregando as mensagens que existirem; canal com chat restrito só gera menos mensagens (o que reduz o sinal). Conferir na primeira live real.

## Já verificado antes (design §3)
`clips:edit` para Create Clip; Get Clips Download exige `editor:manage:clips` ou `channel:manage:clips`; `channel.chat.message` aceita token de usuário com `user:read:chat` para qualquer canal.

## Clipes (Fase 1, modo A) — verificado em 23/11/2026 na referência oficial (dev.twitch.tv/docs/api/reference/clips)

| Ponto | Fato |
|---|---|
| Create Clip | `POST /helix/clips?broadcaster_id=…&duration=…` (`duration` opcional, 5 a 60, precisão 0,1, padrão 30; também `title`). Token de usuário com `clips:edit`. Resposta **202** com `data[0].id` e `edit_url`. |
| Erros do Create Clip | 400 categoria não clipável ou título reprovado; 401 token/escopo; **403** clipes desativados, restritos a seguidores/assinantes, ou usuário banido; **404** canal fora do ar ou inexistente. |
| Quando o clipe existe | Chamar Get Clips com o id; se em **60 s** não vier, considerar que falhou (a página-guia fala em 15 s; usamos o limite maior da referência). |
| Janela capturada | Até 90 s: cerca de 85 s antes da chamada e 5 s depois. |
| Get Clips Download | `GET /helix/clips/downloads?editor_id=…&broadcaster_id=…&clip_id=…` (até 10 clipes). Token de usuário com `editor:manage:clips` ou `channel:manage:clips`; `editor_id` deve ser o dono do token. 100 req/min. Links **temporários**. |
| Resposta do download | `data[]` com `clip_id`, `landscape_download_url` e `portrait_download_url` (ambos podem ser `null`). Clipes não encontrados ou sem acesso ficam **fora** da lista. **403** = usuário não é editor do canal. |
| Alternativa não adotada | **Create Clip From VOD** (`POST /helix/videos/clips`, `vod_id` + `vod_offset` + `duration`, exige `editor:manage:clips`/`channel:manage:clips`): permite clipar um trecho exato da live em curso a partir da VOD. Pode substituir o Create Clip no modo A para cortar a janela certa em vez de “85 s antes da chamada”. Não implementado; fica como melhoria depois de testar o modo A real. |
