"""Texto em voz, local e sem API. Uso:
  tools/tts/venv/Scripts/python.exe tools/tts/sintetizar.py "texto" saida.wav [voz]
Vozes: pf_dora, pm_alex, pm_santa (Kokoro, mais natural, padrão) ou pt_BR-faber-medium (Piper, mais robótica).
Os modelos ficam em tools/tts/models. Imprime a duração do áudio em segundos."""
import sys
import wave
from pathlib import Path

MODELS = Path(__file__).parent / "models"
KOKORO_VOICES = {"pf_dora", "pm_alex", "pm_santa"}


def kokoro(text: str, voice: str, out: Path) -> None:
    import numpy as np
    from kokoro_onnx import Kokoro

    k = Kokoro(str(MODELS / "kokoro-v1.0.int8.onnx"), str(MODELS / "voices-v1.0.bin"))
    samples, rate = k.create(text, voice=voice, speed=1.0, lang="pt-br")
    pcm = (np.clip(samples, -1, 1) * 32767).astype(np.int16)
    with wave.open(str(out), "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(rate)
        wav.writeframes(pcm.tobytes())


def piper(text: str, voice: str, out: Path) -> None:
    from piper import PiperVoice

    model = MODELS / f"{voice}.onnx"
    if not model.exists():
        sys.exit(f"voz não encontrada: {model}")
    with wave.open(str(out), "wb") as wav:
        PiperVoice.load(str(model)).synthesize_wav(text, wav)


def main() -> None:
    if len(sys.argv) < 3:
        sys.exit('uso: sintetizar.py "texto" saida.wav [voz]')
    text, out = sys.argv[1], Path(sys.argv[2])
    voice = sys.argv[3] if len(sys.argv) > 3 else "pf_dora"
    out.parent.mkdir(parents=True, exist_ok=True)
    (kokoro if voice in KOKORO_VOICES else piper)(text, voice, out)
    with wave.open(str(out), "rb") as wav:
        print(f"{wav.getnframes() / wav.getframerate():.2f}")


if __name__ == "__main__":
    main()
