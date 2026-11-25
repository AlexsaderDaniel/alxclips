# Texto em voz (teste local, Piper)

Teste da ferramenta "texto em voz" sem API paga. Mais para frente a voz passa a poder vir da ElevenLabs (decisão do dono, 25/11/2026): por isso o resto do app deve falar com um "provedor de voz" e não com o Piper direto.

## Instalar (uma vez)

```powershell
python -m venv tools\tts\venv
tools\tts\venv\Scripts\python.exe -m pip install piper-tts
```

Voz: `pt_BR-faber-medium` (licença CC0, 60 MB), de `https://huggingface.co/rhasspy/piper-voices/resolve/main/pt/pt_BR/faber/medium/`. Baixe `pt_BR-faber-medium.onnx` e `pt_BR-faber-medium.onnx.json` para `tools/tts/models`.

O programa Piper (`piper-tts`) é GPL-3.0: rodando como ferramenta separada no servidor não há problema; se o app for distribuído para instalar na máquina das pessoas, rever.

## Usar

```powershell
tools\tts\venv\Scripts\python.exe tools\tts\sintetizar.py "Seu texto aqui" tools\tts\out\saida.wav
```

Imprime a duração em segundos. Medido: frase de 6,4 s de áudio em ~3 s (com o carregamento da voz), no processador; o Whisper transcreveu de volta o texto quase igual.

`venv`, `models` e `out` ficam fora do git.
