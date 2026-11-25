import { describe, expect, it } from "vitest";
import { ASPECTS, EXPORT_QUALITIES, type Format } from "@alx/project";
import { ASPECT_OPTIONS, currentChoice, dimensionsFor, FPS_OPTIONS, formatFrom, formatSummary, QUALITY_OPTIONS, QUALITY_KEY, readQuality, RESOLUTION_OPTIONS, sameFormat, writeQuality } from "../lib/export-format";

describe("opções do botão Formato", () => {
  it("as proporções e qualidades oferecidas são exatamente as que o servidor aceita", () => {
    expect(ASPECT_OPTIONS.map((o) => o.v)).toEqual([...ASPECTS]);
    expect(QUALITY_OPTIONS.map((o) => o.v)).toEqual([...EXPORT_QUALITIES]);
  });
  it("resoluções e quadros por segundo", () => {
    expect(RESOLUTION_OPTIONS).toEqual([720, 1080]);
    expect(FPS_OPTIONS).toEqual([24, 30, 60]);
  });
});

describe("dimensionsFor (o lado menor é a resolução: 1080p vertical é 1080×1920)", () => {
  it("calcula largura e altura de cada proporção, sempre em números pares", () => {
    expect(dimensionsFor("9:16", 1080)).toEqual({ width: 1080, height: 1920 });
    expect(dimensionsFor("9:16", 720)).toEqual({ width: 720, height: 1280 });
    expect(dimensionsFor("16:9", 1080)).toEqual({ width: 1920, height: 1080 });
    expect(dimensionsFor("16:9", 720)).toEqual({ width: 1280, height: 720 });
    expect(dimensionsFor("1:1", 1080)).toEqual({ width: 1080, height: 1080 });
    expect(dimensionsFor("4:5", 1080)).toEqual({ width: 1080, height: 1350 });
    expect(dimensionsFor("4:5", 720)).toEqual({ width: 720, height: 900 });
    for (const a of ASPECTS) for (const r of RESOLUTION_OPTIONS) {
      const { width, height } = dimensionsFor(a, r);
      expect(width % 2 + (height % 2), `${a} ${r}`).toBe(0);
    }
  });
});

const fmt = (over: Partial<Format> = {}): Format => ({ aspect: "9:16", width: 1080, height: 1920, fps: 30, ...over });

describe("formatFrom / currentChoice / sameFormat", () => {
  it("monta o formato do projeto a partir da escolha e volta para a escolha", () => {
    expect(formatFrom("1:1", 720, 60)).toEqual({ aspect: "1:1", width: 720, height: 720, fps: 60 });
    expect(currentChoice(fmt())).toEqual({ aspect: "9:16", shortSide: 1080, fps: 30 });
    expect(currentChoice(fmt({ aspect: "16:9", width: 1920, height: 1080 }))).toEqual({ aspect: "16:9", shortSide: 1080, fps: 30 });
  });
  it("compara formatos", () => {
    expect(sameFormat(fmt(), fmt())).toBe(true);
    expect(sameFormat(fmt(), fmt({ fps: 60 }))).toBe(false);
    expect(sameFormat(fmt(), formatFrom("9:16", 720, 30))).toBe(false);
  });
  it("resumo em uma linha", () => {
    expect(formatSummary(fmt())).toBe("9:16 · 1080p · 30 fps");
    expect(formatSummary(fmt({ aspect: "4:5", width: 720, height: 900, fps: 24 }))).toBe("4:5 · 720p · 24 fps");
  });
});

describe("qualidade escolhida (guardada no navegador)", () => {
  const mem = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
  };
  it("o padrão é equilibrada; guarda e lê; valor estranho volta ao padrão", () => {
    const s = mem();
    expect(readQuality(s)).toBe("equilibrada");
    writeQuality("alta", s);
    expect(s.getItem(QUALITY_KEY)).toBe("alta");
    expect(readQuality(s)).toBe("alta");
    s.setItem(QUALITY_KEY, "ultra");
    expect(readQuality(s)).toBe("equilibrada");
  });
  it("sem armazenamento disponível não quebra", () => {
    const quebrado = { getItem: () => { throw new Error("x"); }, setItem: () => { throw new Error("x"); } };
    expect(readQuality(quebrado)).toBe("equilibrada");
    expect(() => writeQuality("rapida", quebrado)).not.toThrow();
  });
});
