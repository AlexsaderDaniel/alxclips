"""Transcreve um ou mais arquivos de áudio/vídeo e imprime JSON (uma linha por arquivo).
Uso: venv\\Scripts\\python.exe transcribe.py [--model small] [--device auto|cuda|cpu] arquivo1 arquivo2 ...
Experimento: serve só de sinal para a detecção, nunca de legenda. Se não ajudar, apague a pasta tools/whisper."""
import argparse
import json
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))


def load(model_name: str, device: str):
    from faster_whisper import WhisperModel

    order = ["cuda", "cpu"] if device == "auto" else [device]
    last = None
    for d in order:
        try:
            ctype = "float16" if d == "cuda" else "int8"
            m = WhisperModel(model_name, device=d, compute_type=ctype, download_root=os.path.join(HERE, "models"))
            return m, d
        except Exception as e:  # noqa: BLE001 - tenta o próximo dispositivo
            last = e
    raise RuntimeError(f"não consegui carregar o modelo: {last}")


def audio(path: str):
    """Decodifica com o ffmpeg (16 kHz, mono) em vez do PyAV, que varia entre versões."""
    import subprocess

    import numpy as np

    raw = subprocess.run(
        ["ffmpeg", "-nostdin", "-v", "error", "-i", path, "-vn", "-ac", "1", "-ar", "16000", "-f", "f32le", "-"],
        check=True, capture_output=True,
    ).stdout
    return np.frombuffer(raw, dtype=np.float32)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", default="small")
    ap.add_argument("--device", default="auto")
    ap.add_argument("files", nargs="+")
    a = ap.parse_args()
    model, device = load(a.model, a.device)
    print(json.dumps({"device": device, "model": a.model}), flush=True)
    for f in a.files:
        t0 = time.time()
        try:
            segs, info = model.transcribe(audio(f), language="pt", vad_filter=True, beam_size=1, condition_on_previous_text=False)
            out = [
                {"start": round(s.start, 2), "end": round(s.end, 2), "text": s.text.strip(),
                 "no_speech": round(s.no_speech_prob, 3), "logprob": round(s.avg_logprob, 3)}
                for s in segs
            ]
            # ensure_ascii (padrão): a saída vai por um pipe e o console do Windows não é UTF-8
            print(json.dumps({"file": f, "seconds": round(time.time() - t0, 2), "duration": round(info.duration, 2), "segments": out}), flush=True)
        except Exception as e:  # noqa: BLE001 - um arquivo ruim não derruba o lote
            print(json.dumps({"file": f, "error": str(e)[:200]}), flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
