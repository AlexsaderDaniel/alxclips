# Texto em voz (rascunho local, Piper)

Voz de rascunho sem API paga. Mais para frente a voz passa a poder vir da ElevenLabs (decisão do dono, 25/11/2026): por isso o resto do app fala com um "provedor de voz" (`apps/web/lib/voice.ts`, tipo `Synth`) e não com o Piper direto.

Motores: **Piper** para as vozes masculinas (Faber, Cadu, Jeff) e **Kokoro** só para as **femininas** (Dora e Bia), porque o Piper não tem voz feminina em português do Brasil. A Bia é a Dora misturada com outra voz feminina do Kokoro (receita em `sintetizar.py`, `KOKORO`); todas falam português. O dono aprovou o Kokoro só para as femininas.

Kokoro (Apache-2.0): `pip install --ignore-requires-python kokoro-onnx` (declara Python < 3.14, mas roda no 3.14) e, em `tools/tts/models`, `kokoro-v1.0.int8.onnx` (88 MB) e `voices-v1.0.bin` (27 MB) de `https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/`. Ids no app: `kokoro:dora`, `kokoro:bia`.

Amostras: depois de mexer nas vozes, `pnpm exec tsx scripts/make-voice-samples.ts` regenera `apps/web/public/voice-samples`.

## Instalar (uma vez)

```powershell
python -m venv tools\tts\venv
tools\tts\venv\Scripts\python.exe -m pip install piper-tts
```

Vozes em `tools/tts/models` (cada voz = `.onnx` + `.onnx.json`, de `https://huggingface.co/rhasspy/piper-voices/resolve/main/pt/pt_BR/<voz>/<qualidade>/`):
- Instaladas (60 MB cada, CC0, todas masculinas): `pt_BR-faber-medium`, `pt_BR-cadu-medium` e `pt_BR-jeff-medium` (esta soa menos clara: o Whisper errou palavras ao transcrevê-la de volta).
- Não instalada: `edresson/low` (CC BY 4.0, pede atribuição; qualidade baixa).

Para uma voz nova aparecer no site, baixe os dois arquivos para `tools/tts/models` e acrescente a voz em `VOICES` (`apps/web/lib/voice-options.ts`).

O programa Piper (`piper-tts`) é GPL-3.0: rodando como ferramenta separada no servidor não há problema; se o app for distribuído para instalar na máquina das pessoas, rever.

## Usar

```powershell
tools\tts\venv\Scripts\python.exe tools\tts\sintetizar.py "Seu texto aqui" tools\tts\out\saida.wav pt_BR-faber-medium
```

Imprime a duração em segundos. Medido: frase de 6,4 s de áudio em ~3 s (com o carregamento da voz), no processador.

`venv`, `models` e `out` ficam fora do git.
