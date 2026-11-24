# Captura de vídeo do modo B (buffer): verificações

Data: 23/11/2026. Escopo: beta fechado, uso local. **Nada daqui sai do beta fechado.**

> **Parecer jurídico sobre o modo B: PENDENTE.** Capturar a transmissão de um terceiro sem acordo com ele ou com a Twitch pode violar os Termos de Serviço da Twitch e direitos autorais. O usuário decidiu seguir sem esse portão durante o MVP local; o risco continua registrado no design (§7) e bloqueia qualquer abertura pública.

## Como o fluxo de vídeo chega até o buffer

Duas etapas separadas: (1) descobrir a URL HLS da live; (2) gravar essa URL em segmentos.

| Opção para a etapa 1 | Reconecta sozinha | Uso | Risco | Situação |
|---|---|---|---|---|
| **streamlink** (código aberto, Python) | Não resolve sozinho: o `ffmpeg` é reiniciado pelo nosso código | Só pede a URL (`--stream-url`); o vídeo passa direto pelo `ffmpeg` | Usa o acesso de reprodução da Twitch que não é a API oficial; pode quebrar quando a Twitch mudar | **Escolhida** |
| yt-dlp | Idem | Idem, ferramenta maior e voltada a download | Mesmo risco | Não escolhida (mais pesada, mesmo resultado) |
| Baixador HLS próprio | Sim, sob nosso controle | Baixo | Exige reproduzir a API não documentada de token de reprodução da Twitch; fragilidade e risco de termos maiores que o das ferramentas mantidas pela comunidade | Rejeitada |

Etapa 2: `ffmpeg -c copy -f segment -segment_time 4 -segment_format mpegts`, **sem recodificar** (CPU baixa). `-live_start_index -1` começa perto da borda ao vivo.

## O que foi verificado nesta máquina

- Cópia de fluxo em segmentos de 4 s a partir de uma fonte H.264 + AAC com keyframe a cada 1 s: gera segmentos contíguos (diferença entre fim de um e início do próximo < 100 ms), enviados ao S3 local com validade `agora + BUFFER_TTL_MIN` (teste `apps/worker/test/recorder.test.ts`).
- Envio, leitura, remoção e link assinado no S3 local (RustFS, compatível com S3): teste `packages/storage/test/storage.test.ts`.
- A faxina de retenção apaga só o que venceu e tolera falha do S3 (teste `apps/worker/test/sweep.test.ts`).
- O `ffmpeg` que falha (fonte inexistente) é reportado com mensagem; `stop()` encerra a gravação.

## O que NÃO foi verificado (precisa de uma live real e do streamlink instalado)

- **Uso de CPU e rede por monitor**, medido numa live real: pendente. Instale com `pip install streamlink` e meça com o Gerenciador de Tarefas durante uma live de teste.
- Se o `ffmpeg` com `-live_start_index -1` se recupera de uma queda breve da live: pendente. A gravação termina com erro e o nosso código reinicia (laço de reinício entra na Tarefa 9).
- O atraso real entre o relógio do chat e o do vídeo (`anchorOffsetMs`): pendente; é o ajuste fino que a primeira live mostra.
- Quanto tempo o link HLS do streamlink permanece válido: pendente (se expirar, o gravador reinicia e pede outro).

## Decisões de implementação

- O horário de cada segmento vem da linha do tempo do próprio vídeo, ancorada no instante em que a gravação começou; erro esperado de alguns segundos, coberto pela margem de ajuste de 5 s do corte.
- Segmentos em `buffer/<monitor>/<n>-<início>.ts`; o objeto some do S3 e a linha recebe `deleted_at` na faxina.
- Retenção: `BUFFER_TTL_MIN` (15 por padrão, valor inicial a medir).
## Tentativa de instalar o streamlink nesta máquina (24/11/2026)

`pip install streamlink` (Python 3.14, venv fora do OneDrive) instalou, mas o streamlink não abre: o Windows bloqueou o módulo nativo `Crypto/Util/_strxor.pyd` (dependência `pycryptodome`) com a mensagem "Uma política de Controle de Aplicativo bloqueou este arquivo". Não contornei o bloqueio (é uma proteção do sistema). Consequência: o modo B de vídeo **não foi testado com uma live real**. Opções, a decidir pelo usuário: liberar a política para esse arquivo, ou usar uma instalação do streamlink com binários assinados (instalador oficial do streamlink para Windows).
