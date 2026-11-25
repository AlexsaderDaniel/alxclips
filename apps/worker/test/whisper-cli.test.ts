import { describe, expect, it } from "vitest";
import { parseWhisperOutput } from "../src/transcribe/whisper";

describe("parseWhisperOutput (saída do transcribe.py)", () => {
  it("ignora o cabeçalho, o BOM e linhas que não são JSON, e devolve um resultado por arquivo", () => {
    const out = [
      "﻿" + JSON.stringify({ device: "cpu", model: "small" }),
      "um aviso qualquer do Python",
      JSON.stringify({ file: "a.mp4", seconds: 3, duration: 30, segments: [{ start: 0, end: 2, text: "oi", no_speech: 0.1, logprob: -0.2 }] }),
      JSON.stringify({ file: "b.mp4", error: "áudio ilegível" }),
    ].join("\r\n");
    const r = parseWhisperOutput(out);
    expect(r).toHaveLength(2);
    expect(r[0]).toMatchObject({ file: "a.mp4", segments: [{ text: "oi" }] });
    expect(r[1]).toEqual({ file: "b.mp4", error: "áudio ilegível" });
  });

  it("saída vazia dá lista vazia", () => {
    expect(parseWhisperOutput("")).toEqual([]);
  });
});
