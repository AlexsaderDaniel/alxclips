"""Texto em voz com o Piper (local, sem API). Uso:
  tools/tts/venv/Scripts/python.exe tools/tts/sintetizar.py "texto" saida.wav [voz]
A voz padrão é pt_BR-faber-medium (tools/tts/models). Imprime a duração do áudio em segundos."""
import sys
import wave
from pathlib import Path

from piper import PiperVoice

MODELS = Path(__file__).parent / "models"


def main() -> None:
    if len(sys.argv) < 3:
        sys.exit("uso: sintetizar.py \"texto\" saida.wav [voz]")
    text, out = sys.argv[1], Path(sys.argv[2])
    voice_name = sys.argv[3] if len(sys.argv) > 3 else "pt_BR-faber-medium"
    model = MODELS / f"{voice_name}.onnx"
    if not model.exists():
        sys.exit(f"voz não encontrada: {model}")
    voice = PiperVoice.load(str(model))
    out.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(out), "wb") as wav:
        voice.synthesize_wav(text, wav)
    with wave.open(str(out), "rb") as wav:
        print(f"{wav.getnframes() / wav.getframerate():.2f}")


if __name__ == "__main__":
    main()
