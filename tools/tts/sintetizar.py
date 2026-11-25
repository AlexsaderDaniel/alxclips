"""Texto em voz com o Piper (local, sem API). Uso:
  tools/tts/venv/Scripts/python.exe tools/tts/sintetizar.py "texto" saida.wav [voz]
A voz padrão é pt_BR-faber-medium; outras vozes do Piper entram ao colocar o .onnx (e o .onnx.json) em tools/tts/models.
Imprime a duração do áudio em segundos."""
import sys
import wave
from pathlib import Path

from piper import PiperVoice

MODELS = Path(__file__).parent / "models"


def main() -> None:
    if len(sys.argv) < 3:
        sys.exit('uso: sintetizar.py "texto" saida.wav [voz]')
    text, out = sys.argv[1], Path(sys.argv[2])
    voice = sys.argv[3] if len(sys.argv) > 3 else "pt_BR-faber-medium"
    model = MODELS / f"{voice}.onnx"
    if not model.exists():
        sys.exit(f"voz não encontrada: {model}")
    out.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(out), "wb") as wav:
        PiperVoice.load(str(model)).synthesize_wav(text, wav)
    with wave.open(str(out), "rb") as wav:
        print(f"{wav.getnframes() / wav.getframerate():.2f}")


if __name__ == "__main__":
    main()
