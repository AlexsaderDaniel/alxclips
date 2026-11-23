# Arquitetura técnica

## Visão geral

Pipeline do link da live ao MP4, com o caminho dos custos (no documento original é um diagrama; aqui está em texto).

Fluxo principal, em duas linhas:

1. Link da live (Twitch no MVP) → Monitor da live (chat + buffer) → Pontuação (escolhe os momentos) → Cortador (recorta do buffer).
2. Cortador → **Projeto editável** (linha do tempo em JSON) → Editor (ajuste manual) → Render (gera o MP4) → MP4 exportado (9:16 ou 16:9).

Caminho dos custos:

- Serviços de IA (voz e edição por IA) alimentam o Editor e gravam no Livro de custos.
- O Render também grava no Livro de custos.
- O Livro de custos (toda chamada paga) alimenta o Painel admin (gasto e receita).

Ideia central: tudo que a IA produz vira um projeto editável antes de virar vídeo.

O corte sai do monitor já como projeto na linha do tempo; voz e edição por comando entram pelo editor, e todo serviço pago grava no livro de custos que alimenta o painel admin.

## Monitoramento de lives

O monitor combina sinais da live e só abre um corte quando a pontuação passa do limite do perfil escolhido pelo usuário. O sinal mais barato é o chat: ferramentas de mercado pontuam picos de atividade do chat sem tocar em áudio ou vídeo ([Klypra](https://klypra.app/features/highlight-detection)), e outras combinam vídeo, áudio e chat ([ViddyFlow](https://viddyflow.com/tools/clip-just-chatting-streams/)).

| Sinal | Fonte | Custo | Fase |
| --- | --- | --- | --- |
| Pico do chat: mensagens por segundo, emotes, "kkkk" | Chat da Twitch (EventSub ou IRC) | baixo; sem vídeo | 1 |
| Áudio: risada, grito, silêncio seguido de pico | Áudio do buffer da live | CPU ou GPU própria | 2 |
| Fala transcrita: palavras-chave e reação | Transcrição do áudio | cobrado por minuto de fala | 2 |
| Imagem: cena, susto visual | Quadros do buffer | alto; só se os outros não bastarem | 3+ |

Fluxo de cada live:

1. Um worker próprio conecta ao chat e ao vídeo e mantém um buffer deslizante dos últimos minutos.
2. A cada janela de tempo calcula os sinais e uma pontuação.
3. Pontuação acima do limite abre um momento; momentos vizinhos se fundem e há um intervalo mínimo entre cortes.
4. O cortador recorta o trecho antes e depois do pico, guarda o arquivo e cria o projeto editável.
5. A aba Cortes recebe o corte na hora por WebSocket.
6. Aprovar ou descartar alimenta a calibração do limite daquele usuário.

**Dois modos de captura (decisão pendente).** No modo A, a API de clipes da Twitch cria um clipe de 5 a 60 segundos ([Twitch](https://dev.twitch.tv/docs/api/clips/)); não copiamos a live, mas não confirmei se há download oficial do arquivo, que o editor precisa. No modo B, gravamos a live num buffer temporário e cortamos dele; isso permite editar tudo, mas é cópia de conteúdo de terceiros. Minha recomendação: construir o modo B, que o editor exige, com descarte rápido do buffer e revisão jurídica antes do lançamento público, e manter o modo A como plano de contingência se o jurídico vetar o B.

## Editor e formato da linha do tempo

O projeto é um JSON versionado que a IA escreve e o editor lê; por isso tudo que a IA faz continua editável. Exemplo reduzido do formato (a definir no desenvolvimento):

```json
{
  "schemaVersion": 1,
  "format": { "aspect": "9:16", "fps": 30 },
  "assets": [
    { "id": "a1", "type": "video", "origin": "live_clip" },
    { "id": "a2", "type": "audio", "origin": "tts" }
  ],
  "tracks": [
    { "type": "video", "clips": [{ "assetId": "a1", "start": 0, "in": 3.2, "out": 41.0 }] },
    { "type": "caption", "clips": [{ "start": 0, "end": 2.4, "text": "..." }] },
    { "type": "audio", "clips": [{ "assetId": "a2", "start": 0, "gain": 1.0 }] }
  ],
  "meta": { "createdBy": "ai:live-monitor", "reason": "chat_spike", "score": 0.0 }
}
```

Regras do formato:

- Cada clipe guarda quem o criou (IA ou usuário) e os parâmetros da geração (prompt, voz, velocidade), para regenerar sem perder o resto.
- A edição por comando emite operações (adicionar, aparar, mover, apagar) e não reescreve o JSON inteiro; assim cada passo pode ser desfeito.
- O mesmo JSON alimenta a prévia no navegador e o render no servidor, para o vídeo exportado ficar igual ao que o usuário viu.

**Ponto de partida do editor.** Existem bases abertas de editor no navegador: [OpenCut](https://tsjohnnychan.medium.com/opencut-building-a-privacy-first-video-editor-that-runs-entirely-in-your-browser-4065fa1bf8fa) (MIT) e [OpenReel](https://github.com/Augani/openreel-video), com timeline multitrilha; o [Twick](https://img.ly/blog/best-open-source-video-editor-sdks-2025-roundup/) exporta no navegador (só Chrome e Edge) ou no servidor com FFmpeg, e a licença do Remotion é própria. Antes de decidir, o desenvolvimento deve fazer um teste curto com duas delas e escolher por três critérios: licença que permita uso comercial, timeline serializável em JSON e render no servidor.

## Stack, infraestrutura e modelo de dados

A stack abaixo é proposta minha, escolhida para compartilhar o formato do projeto entre editor e servidor em TypeScript; o desenvolvimento pode trocar uma peça se justificar.

| Camada | Escolha | Motivo |
| --- | --- | --- |
| Web e editor | Next.js, React, TypeScript | o editor e a base aberta escolhida já são React |
| API e workers | Node.js com TypeScript | mesmo schema de projeto nos dois lados |
| Análise de áudio (fase 2) | Python em worker separado | bibliotecas de áudio e modelos locais |
| Banco | PostgreSQL | usuários, projetos, créditos e livro de custos |
| Fila e tempo real | Redis com fila de jobs e WebSocket | jobs de render e IA; feed da aba Cortes |
| Arquivos | Armazenamento compatível com S3 | vídeos e áudios com link assinado |
| Vídeo | FFmpeg | cortes do buffer e render do MP4 |
| Hospedagem | VPS para monitores e render; app web separado | live é processo longo e não cabe em função curta |

Modelo de dados (tabelas principais):

| Tabela | O que guarda | Campos-chave |
| --- | --- | --- |
| `users` | conta e plano | email, plano, saldo de créditos |
| `credit_ledger` | cada débito ou crédito do cliente | user, valor, motivo, referência |
| `monitors` | uma live monitorada | user, plataforma, canal, status, perfil, início |
| `cut_profiles` | preferências de corte | tipos de momento, sensibilidade, duração, formato |
| `moments` | momento detectado | monitor, início, fim, pontuação, sinais, estado (pendente, aprovado, descartado) |
| `projects` | projeto da linha do tempo | user, versão do schema, JSON, momento de origem |
| `assets` | arquivos do projeto | projeto, tipo, chave no armazenamento, origem, duração |
| `jobs` | trabalhos de render e IA | tipo, estado, tentativas |
| `cost_events` | livro de custos: toda chamada paga | provedor, serviço, unidades, custo unitário, custo total, user, job, data |
| `fixed_costs` | custos fixos mensais (VPS etc.) | provedor, mês, valor |
| `exports` | vídeo exportado | projeto, formato, arquivo, estado |
