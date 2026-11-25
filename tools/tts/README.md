# Texto em voz (teste local)

Teste da ferramenta "texto em voz" sem API paga. Mais para frente a voz passa a poder vir da ElevenLabs (decisão do dono, 25/11/2026): por isso o resto do app deve falar com um "provedor de voz" e não com um motor direto.

## Motores

- **Kokoro** (padrão, mais natural): licença Apache-2.0, vozes pt-BR `pf_dora` (feminina), `pm_alex` e `pm_santa` (masculinas). Modelo int8 de 88 MB + vozes de 27 MB. ~6 s de áudio em ~2 s no processador.
- **Piper** (mais robótico, mais leve): voz `pt_BR-faber-medium` (CC0, 60 MB). O programa é GPL-3.0: como ferramenta separada no servidor não há problema; se o app for distribuído para instalar na máquina das pessoas, rever.

## Instalar (uma vez)

```powershell
python -m venv tools\tts\venv
tools\tts\venv\Scripts\python.exe -m pip install piper-tts
tools\tts\venv\Scripts\python.exe -m pip install --ignore-requires-python kokoro-onnx
```

O `kokoro-onnx` declara Python < 3.14, mas roda no 3.14 (testado), por isso o `--ignore-requires-python`.

Arquivos em `tools/tts/models` (baixe e coloque lá):
- `kokoro-v1.0.int8.onnx` e `voices-v1.0.bin`, de `https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/`
- `pt_BR-faber-medium.onnx` e `pt_BR-faber-medium.onnx.json`, de `https://huggingface.co/rhasspy/piper-voices/resolve/main/pt/pt_BR/faber/medium/`

## Usar

```powershell
tools\tts\venv\Scripts\python.exe tools\tts\sintetizar.py "Seu texto aqui" tools\tts\out\saida.wav pf_dora
```

Imprime a duração em segundos. Conferido transcrevendo o áudio de volta com o Whisper: as três vozes do Kokoro voltaram com o texto igual ao original.

`venv`, `models` e `out` ficam fora do git.
