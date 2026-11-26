"""Texto em voz, local e sem API. Uso:
  tools/tts/venv/Scripts/python.exe tools/tts/sintetizar.py "texto" saida.wav [voz]
Vozes masculinas: modelos do Piper em tools/tts/models (pt_BR-faber-medium, pt_BR-cadu-medium, pt_BR-jeff-medium).
Vozes femininas (o Piper não tem em pt-BR): kokoro:dora e kokoro:bia, do Kokoro (Apache-2.0); a Bia é a Dora misturada com outra voz feminina.
Imprime a duração do áudio em segundos."""
import sys
import wave
from pathlib import Path

MODELS = Path(__file__).parent / "models"

# voz do Kokoro = receita de mistura dos "estilos" de voz (nome, peso); todas falam em português do Brasil
KOKORO = {
    "dora": [("pf_dora", 1.0)],
    "bia": [("pf_dora", 0.55), ("af_bella", 0.45)],
}


def kokoro(text: str, name: str, out: Path) -> None:
    import numpy as np
    from kokoro_onnx import Kokoro

    if name not in KOKORO:
        sys.exit(f"voz não encontrada: kokoro:{name}")
    k = Kokoro(str(MODELS / "kokoro-v1.0.int8.onnx"), str(MODELS / "voices-v1.0.bin"))
    style = sum(weight * k.get_voice_style(voice) for voice, weight in KOKORO[name])
    samples, rate = k.create(text, voice=style, speed=1.0, lang="pt-br")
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
    voice = sys.argv[3] if len(sys.argv) > 3 else "kokoro:dora"
    out.parent.mkdir(parents=True, exist_ok=True)
    if voice.startswith("kokoro:"):
        kokoro(text, voice.split(":", 1)[1], out)
    else:
        piper(text, voice, out)
    with wave.open(str(out), "rb") as wav:
        print(f"{wav.getnframes() / wav.getframerate():.2f}")


if __name__ == "__main__":
    main()
