import { describe, expect, it } from "vitest";
import { audioTrimsToFit, clipIds } from "../lib/audio-fit";

type Clip = { id: string; mediaId: string; startTime: number; duration: number; inPoint: number; outPoint: number; speed?: number };
const clip = (id: string, mediaId: string, startTime: number, duration: number, o: Partial<Clip> = {}): Clip => ({ id, mediaId, startTime, duration, inPoint: 0, outPoint: duration, ...o });
const project = (clips: Record<string, Clip[]>) => ({
  mediaLibrary: { items: [{ id: "v", type: "video" }, { id: "a", type: "audio" }, { id: "i", type: "image" }] },
  timeline: { tracks: Object.entries(clips).map(([id, cs]) => ({ id, clips: cs })) },
});

describe("audioTrimsToFit (áudio novo que passa do fim do vídeo é encurtado)", () => {
  it("o caso do josefina: áudio de 118 s sobre um vídeo de 20 s => corta o fim do áudio em 20 s", () => {
    const p = project({ v: [clip("cv", "v", 0, 20)], m: [clip("cm", "a", 0, 118)] });
    expect(audioTrimsToFit(p, new Set(["cv"]))).toEqual([{ clipId: "cm", outPoint: 20 }]);
  });

  it("começando no meio do vídeo e com ponto de entrada na fonte: o fim vale entrada + o que cabe", () => {
    const p = project({ v: [clip("cv", "v", 0, 20)], m: [clip("cm", "a", 5, 100, { inPoint: 10, outPoint: 110 })] });
    expect(audioTrimsToFit(p, new Set(["cv"]))).toEqual([{ clipId: "cm", outPoint: 25 }]); // 10 + (20 - 5)
  });

  it("com velocidade 2, cabe o dobro de fonte", () => {
    const p = project({ v: [clip("cv", "v", 0, 20)], m: [clip("cm", "a", 0, 50, { speed: 2, inPoint: 0, outPoint: 100 })] });
    expect(audioTrimsToFit(p, new Set(["cv"]))).toEqual([{ clipId: "cm", outPoint: 40 }]);
  });

  it("não mexe no que já cabe, no que começa depois do fim do vídeo (foi posto lá de propósito) e nos clipes que já existiam", () => {
    const p = project({ v: [clip("cv", "v", 0, 20)], m: [clip("curto", "a", 0, 10), clip("depois", "a", 25, 30), clip("antigo", "a", 0, 99)] });
    expect(audioTrimsToFit(p, new Set(["cv", "antigo"]))).toEqual([]);
  });

  it("áudio posto quase no fim do vídeo (sobra menos de meio segundo) fica como está: um pedacinho de 0,03 s não serve a ninguém", () => {
    const p = project({ v: [clip("cv", "v", 0, 20)], m: [clip("cm", "a", 19.97, 118)] });
    expect(audioTrimsToFit(p, new Set(["cv"]))).toEqual([]);
    const q = project({ v: [clip("cv", "v", 0, 20)], m: [clip("cm", "a", 19.4, 118)] });
    expect(audioTrimsToFit(q, new Set(["cv"]))).toEqual([{ clipId: "cm", outPoint: expect.closeTo(0.6, 5) }]);
  });

  it("só áudio é encurtado: vídeo e imagem em outras trilhas não", () => {
    const p = project({ v: [clip("cv", "v", 0, 20)], o: [clip("img", "i", 0, 60), clip("b-roll", "v", 0, 60)] });
    expect(audioTrimsToFit(p, new Set(["cv"]))).toEqual([]);
  });

  it("sem vídeo na linha do tempo não há fim a respeitar", () => {
    expect(audioTrimsToFit(project({ m: [clip("cm", "a", 0, 118)] }), new Set())).toEqual([]);
    expect(audioTrimsToFit({}, new Set())).toEqual([]);
  });

  it("uma folga de 50 ms é tolerada (arredondamento do editor)", () => {
    const p = project({ v: [clip("cv", "v", 0, 20)], m: [clip("cm", "a", 0, 20.04)] });
    expect(audioTrimsToFit(p, new Set(["cv"]))).toEqual([]);
  });
});

describe("clipIds", () => {
  it("lista os ids de todos os clipes da linha do tempo", () => {
    expect([...clipIds(project({ v: [clip("a1", "v", 0, 1)], m: [clip("a2", "a", 0, 1)] }))].sort()).toEqual(["a1", "a2"]);
    expect([...clipIds({})]).toEqual([]);
  });
});
