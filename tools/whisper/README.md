# Whisper (experimento)

Transcreve os cortes já prontos e guarda um resumo em `moments.signals.transcript`, só como sinal para a detecção (nunca como legenda). Roda no worker, um lote por vez, em prioridade baixa. Se não ajudar a escolher melhores cortes, é para apagar.

## Instalar (uma vez)

```powershell
python -m venv tools\whisper\venv
tools\whisper\venv\Scripts\python.exe -m pip install faster-whisper
```

O modelo (`small`, ~480 MB) é baixado sozinho para `tools/whisper/models` na primeira transcrição. Ligue com `WHISPER_ENABLED=true` no `.env` e reinicie o worker.

## Medir se ajuda

- `scripts/whisper-export.ts <login>` baixa os cortes de um usuário para `tools/whisper/samples` (com o que foi aprovado ou descartado).
- `moments.signals.transcript` tem `words`, `speechSec`, `repeated` (alucinação filtrada) e `text` (primeiros 300 caracteres) de cada corte.
- Compare aprovados contra descartados: se cortes com pouca fala forem os descartados, o sinal vale a pena entrar na nota.

## Desfazer

Desligue `WHISPER_ENABLED`, apague `tools/whisper`, `apps/worker/src/transcribe`, `scripts/whisper-export.ts` e os testes `transcript-summary`, `transcribe-sweep` e `whisper-cli`.

## GPU

Hoje roda no processador (`WHISPER_DEVICE=cpu`). Para usar a placa NVIDIA faltam as bibliotecas CUDA (`nvidia-cublas-cu12` e `nvidia-cudnn-cu12`); não foi preciso até agora.
