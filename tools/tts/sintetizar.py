"""Texto em voz, local e sem API. Uso:
  tools/tts/venv/Scripts/python.exe tools/tts/sintetizar.py "texto" saida.wav [voz]
Vozes masculinas: modelos do Piper em tools/tts/models (pt_BR-faber-medium, pt_BR-cadu-medium, pt_BR-jeff-medium).
Vozes femininas (o Piper não tem em pt-BR): kokoro:dora e kokoro:bia, do Kokoro (Apache-2.0); a Bia é a Dora misturada com outra voz feminina.
Imprime a duração do áudio em segundos."""
import os
import subprocess
import sys
import wave
from pathlib import Path

MODELS = Path(__file__).parent / "models"

# voz do Kokoro = receita de mistura dos "estilos" de voz (nome, peso); todas falam em português do Brasil
KOKORO = {
    "dora": [("pf_dora", 1.0)],
    "bia": [("pf_dora", 0.55), ("af_bella", 0.45)],
}
# Vozes que recebem os sons no formato em que o modelo foi treinado (a tabela do G2P dele, o misaki): sem isso a
# pronúncia puxa para a de Portugal. A Bia continua como antes (decisão do dono, 30/11/2026).
SONS_DO_TREINO = {"dora"}
E2M = [("a^ɪ", "I"), ("a^ʊ", "W"), ("d^z", "ʣ"), ("d^ʒ", "ʤ"), ("e^ɪ", "A"), ("o^ʊ", "O"), ("ə^ʊ", "Q"), ("s^s", "S"), ("t^s", "ʦ"), ("t^ʃ", "ʧ"), ("ɔ^ɪ", "Y")]


def sons(text: str, vocab) -> str:
    """Texto em fonemas do português do Brasil. Chamar depois de criar o Kokoro, que aponta o espeak."""
    import phonemizer

    ps = phonemizer.phonemize(text.strip(), "pt-br", preserve_punctuation=True, with_stress=True, tie="^", language_switch="remove-flags")
    for old, new in E2M:
        ps = ps.replace(old, new)
    return "".join(c for c in ps.replace("^", "").replace("-", "") if c in vocab).strip()


def kokoro(text: str, name: str, out: Path) -> None:
    import numpy as np
    from kokoro_onnx import Kokoro

    if name not in KOKORO:
        sys.exit(f"voz não encontrada: kokoro:{name}")
    k = Kokoro(str(MODELS / "kokoro-v1.0.int8.onnx"), str(MODELS / "voices-v1.0.bin"))
    style = sum(weight * k.get_voice_style(voice) for voice, weight in KOKORO[name])
    ready = name in SONS_DO_TREINO
    samples, rate = k.create(sons(text, k.tokenizer.vocab) if ready else text, voice=style, speed=1.0, lang="pt-br", is_phonemes=ready)
    pcm = (np.clip(samples, -1, 1) * 32767).astype(np.int16)
    with wave.open(str(out), "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(rate)
        wav.writeframes(pcm.tobytes())


# Acabamento por voz, em filtros do ffmpeg. O Jeff vem com chiado de fundo e som abafado; o dono escolheu este
# ouvindo (30/11/2026): tira o chiado, dá grave e agudo e baixa o meio.
ACABAMENTO = {
    "pt_BR-jeff-medium": "afftdn=nr=24:nf=-48:tn=1,volume=-4dB,bass=g=4:f=170,equalizer=f=950:t=q:w=0.9:g=-4,"
    "equalizer=f=3500:t=q:w=1:g=3,treble=g=6:f=5500,alimiter=limit=0.95:level=false",
}


def acabar(path: Path, filtro: str) -> None:
    """Aplica os filtros e deixa o pico em -1 dB."""
    import numpy as np

    done = path.with_suffix(".acabado.wav")
    subprocess.run([os.environ.get("FFMPEG_PATH") or "ffmpeg", "-v", "error", "-y", "-i", str(path), "-af", filtro, "-c:a", "pcm_s16le", str(done)], check=True)
    with wave.open(str(done), "rb") as wav:
        params, pcm = wav.getparams(), np.frombuffer(wav.readframes(wav.getnframes()), np.int16).astype(np.float64)
    pcm *= 0.891 * 32767 / max(1.0, np.abs(pcm).max())
    with wave.open(str(path), "wb") as wav:
        wav.setparams(params)
        wav.writeframes(pcm.astype(np.int16).tobytes())
    done.unlink()


def piper(text: str, voice: str, out: Path) -> None:
    from piper import PiperVoice

    model = MODELS / f"{voice}.onnx"
    if not model.exists():
        sys.exit(f"voz não encontrada: {model}")
    with wave.open(str(out), "wb") as wav:
        PiperVoice.load(str(model)).synthesize_wav(text, wav)
    if voice in ACABAMENTO:
        acabar(out, ACABAMENTO[voice])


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
