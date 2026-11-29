import { describe, expect, it } from "vitest";
import { actionRatio, lockRatio, moveBox, resizeBox, startFraming } from "../lib/framing-box";

const HD = { width: 1920, height: 1080 };
const OUT = { width: 1080, height: 1920 };
const inside = (b: { x: number; y: number; w: number; h: number }) => b.x >= 0 && b.y >= 0 && b.x + b.w <= 1.000001 && b.y + b.h <= 1.000001;
const box = { x: 0.1, y: 0.1, w: 0.3, h: 0.3 };

describe("caixas do enquadramento", () => {
  it("mover nunca sai do quadro", () => {
    expect(moveBox(box, 0.05, -0.05)).toEqual({ x: expect.closeTo(0.15), y: expect.closeTo(0.05), w: 0.3, h: 0.3 });
    expect(moveBox(box, 5, -5)).toEqual({ x: expect.closeTo(0.7), y: 0, w: 0.3, h: 0.3 });
  });

  it("redimensionar respeita o mínimo e as bordas; com proporção travada ela se mantém", () => {
    expect(resizeBox(box, -5, -5)).toMatchObject({ w: 0.05, h: 0.05 });
    expect(resizeBox(box, 5, 5)).toMatchObject({ w: 0.9, h: 0.9 });
    for (const dw of [-5, -0.1, 0.1, 5]) {
      const r = resizeBox(box, dw, 0, 0.5);
      expect(r.w / r.h).toBeCloseTo(0.5, 5);
      expect(inside(r)).toBe(true);
      expect(Math.min(r.w, r.h)).toBeGreaterThanOrEqual(0.05 - 1e-9);
    }
  });

  it("a caixa da ação segue a proporção da parte de baixo (muda com a câmera)", () => {
    expect(actionRatio(HD, OUT, null)).toBeCloseTo((9 / 16) * (1080 / 1920), 5);
    expect(actionRatio(HD, OUT, { x: 0, y: 0, w: 0.25, h: 0.25 })).toBeCloseTo((1080 / 1312) * (1080 / 1920), 4);
    const r = lockRatio({ x: 0.7, y: 0, w: 0.3, h: 1 }, 0.46);
    expect(r.w / r.h).toBeCloseTo(0.46, 5);
    expect(inside(r)).toBe(true);
  });

  it("o ponto de partida já vem na proporção certa e dentro do quadro", () => {
    for (const camera of [true, false]) {
      const f = startFraming(null, HD, OUT, camera);
      expect(Boolean(f.camera)).toBe(camera);
      expect(inside(f.action!)).toBe(true);
      expect(f.action!.w / f.action!.h).toBeCloseTo(actionRatio(HD, OUT, f.camera), 4);
    }
    const salvo = { camera: { x: 0.5, y: 0.5, w: 0.2, h: 0.2 }, action: null };
    expect(startFraming(salvo, HD, OUT, true).camera).toEqual(salvo.camera);
    expect(startFraming(salvo, HD, OUT, false).camera).toBeNull();
  });
});
