import { describe, expect, it } from "vitest";
import { applyFraming, CAMERA_TRACK_ID, framingLayout, parseFraming, removeCamera, validateProject, type MediaClip, type Project } from "@alx/project";

const AI = { kind: "ai" as const, actor: "t" };
const clip = (id: string, startMs: number, inMs: number, outMs: number): MediaClip => ({ type: "media", id, assetId: "a1", startMs, inMs, outMs, volume: 1, speed: 1, transform: { fit: "cover", crop: { x: 0.341797, y: 0, w: 0.316406, h: 1 } }, createdBy: AI });
const project = (src = { width: 1920, height: 1080 }): Project => ({
  schemaVersion: "1.0.0", minReaderVersion: "1.0.0", id: "8a1c2e90-1b3d-4a77-8d0e-2f6c7a9b1c3d", revision: 1,
  format: { aspect: "9:16", width: 1080, height: 1920, fps: 30 },
  assets: [{ id: "a1", kind: "video", origin: "live_buffer", storageKey: "cuts/u/a.mp4", durationMs: 60000, ...src, hasAudio: true, createdBy: AI }],
  tracks: [
    { id: "t_video", kind: "video", name: "Vídeo", muted: false, locked: false, clips: [clip("c_main", 0, 1000, 9000)] },
    { id: "t_texto", kind: "text", name: "Texto", muted: false, locked: false, clips: [{ type: "text", id: "tx", startMs: 0, durationMs: 1000, text: "oi", createdBy: AI }] },
  ],
  meta: { createdBy: AI, createdAt: "2026-11-29T00:00:00.000Z" },
});
const CAM = { x: 0.02, y: 0.05, w: 0.25, h: 0.25 }; // 480x270 px: 16:9
const framing = { camera: CAM, action: { x: 0.3, y: 0, w: 0.5, h: 1 } };
const media = (p: Project, track = 0) => p.tracks[track]!.clips as MediaClip[];
/** proporção em pixels do recorte na fonte */
const cropAspect = (c: { w: number; h: number }, s = { width: 1920, height: 1080 }) => (c.w * s.width) / (c.h * s.height);

describe("applyFraming", () => {
  it("horizontal: a tela inteira, sem câmera", () => {
    const p = applyFraming(project(), "16:9", framing);
    expect(p.format).toEqual({ aspect: "16:9", width: 1920, height: 1080, fps: 30 });
    expect(media(p)[0]!.transform).toEqual({ fit: "cover", crop: { x: 0, y: 0, w: 1, h: 1 } });
    expect(p.tracks.map((t) => t.id)).toEqual(["t_video", "t_texto"]);
    expect(validateProject(p).ok).toBe(true);
  });

  it("vertical sem enquadramento: o recorte central de sempre", () => {
    const c = media(applyFraming(project(), "9:16", null))[0]!.transform!;
    expect(c.frame).toBeUndefined();
    expect(c.crop!.w).toBeCloseTo(1080 * (9 / 16) / 1920, 5);
    expect(c.crop!.x).toBeCloseTo((1 - c.crop!.w) / 2, 5);
  });

  it("vertical sem câmera: a caixa da ação, ajustada para 9:16 por dentro dela", () => {
    const c = media(applyFraming(project(), "9:16", { camera: null, action: { x: 0.5, y: 0, w: 0.4, h: 1 } }))[0]!.transform!;
    expect(cropAspect(c.crop!)).toBeCloseTo(9 / 16, 4);
    expect(c.crop!.x + c.crop!.w / 2).toBeCloseTo(0.7, 4);
    expect(c.frame).toBeUndefined();
  });

  it("vertical com câmera 16:9: câmera em cima (608 px), ação embaixo, câmera sem som, sem distorcer", () => {
    const p = applyFraming(project(), "9:16", framing);
    expect(p.tracks.map((t) => t.id)).toEqual(["t_video", CAMERA_TRACK_ID, "t_texto"]);
    expect(p.tracks[1]).toMatchObject({ name: "Câmera", muted: true });
    const action = media(p, 0)[0]!;
    const cam = media(p, 1)[0]!;
    expect(cam.transform!.frame).toEqual({ x: 0, y: 0, w: 1, h: expect.closeTo(608 / 1920, 6) });
    expect(action.transform!.frame!.y).toBeCloseTo(608 / 1920, 6);
    expect(action.transform!.frame!.h).toBeCloseTo(1 - 608 / 1920, 6);
    expect(cropAspect(cam.transform!.crop!)).toBeCloseTo(1080 / 608, 3);
    expect(cropAspect(action.transform!.crop!)).toBeCloseTo(1080 / 1312, 3);
    expect(cam).toMatchObject({ id: "cam_c_main", startMs: 0, inMs: 1000, outMs: 9000 });
    expect(media(p, 2)[0]).toEqual(project().tracks[1]!.clips[0]);
    expect(p.ext).toEqual({ framing });
    expect(validateProject(p).ok).toBe(true);
  });

  it("a parte da câmera fica entre 25% e 50% da altura", () => {
    const h = (cam: typeof CAM) => framingLayout({ width: 1920, height: 1080 }, { width: 1080, height: 1920 }, { camera: cam, action: null }).camera!.frame.h;
    expect(h({ x: 0, y: 0, w: 0.9, h: 0.1 })).toBeCloseTo(0.25, 3); // muito larga
    expect(h({ x: 0, y: 0, w: 0.1, h: 0.9 })).toBeCloseTo(0.5, 3); // muito alta
  });

  it("fonte em pé ou 4:3: os recortes ficam dentro de 0..1", () => {
    for (const src of [{ width: 720, height: 1280 }, { width: 1440, height: 1080 }]) {
      const p = applyFraming(project(src), "9:16", { camera: { x: 0.9, y: 0.9, w: 0.1, h: 0.1 }, action: { x: 0, y: 0, w: 1, h: 1 } });
      for (const c of [...media(p, 0), ...media(p, 1)]) {
        const k = c.transform!.crop!;
        expect(Math.min(k.x, k.y)).toBeGreaterThanOrEqual(0);
        expect(Math.max(k.x + k.w, k.y + k.h)).toBeLessThanOrEqual(1.000001);
      }
      expect(validateProject(p).ok).toBe(true);
    }
  });

  it("reaplicar realinha a câmera com o vídeo dividido, sem duplicar a trilha", () => {
    const first = applyFraming(project(), "9:16", framing);
    first.tracks[0]!.clips = [clip("c_main", 0, 1000, 3000), clip("novo", 2000, 5000, 9000)]; // dividido no editor, câmera intacta
    const p = applyFraming(first, "9:16", framing);
    expect(p.tracks.filter((t) => t.id === CAMERA_TRACK_ID)).toHaveLength(1);
    expect(media(p, 1).map((c) => [c.id, c.startMs, c.inMs, c.outMs])).toEqual([["cam_c_main", 0, 1000, 3000], ["cam_novo", 2000, 5000, 9000]]);
    expect(validateProject(p).ok).toBe(true);
  });

  it("mantém a resolução e os quadros por segundo escolhidos no editor", () => {
    const base = { ...project(), format: { aspect: "9:16" as const, width: 720, height: 1280, fps: 60 as const } };
    expect(applyFraming(base, "16:9", null).format).toEqual({ aspect: "16:9", width: 1280, height: 720, fps: 60 });
  });

  it("removeCamera tira a camada e devolve o vídeo inteiro", () => {
    const p = removeCamera(applyFraming(project(), "9:16", framing));
    expect(p.tracks.map((t) => t.id)).toEqual(["t_video", "t_texto"]);
    expect(media(p)[0]!.transform).toEqual({ fit: "cover" });
    const semCamera = project();
    expect(removeCamera(semCamera)).toBe(semCamera);
  });
});

describe("parseFraming", () => {
  it("aceita caixas dentro da tela e recusa o resto", () => {
    expect(parseFraming(framing)).toEqual(framing);
    expect(parseFraming({ camera: null, action: null })).toEqual({ camera: null, action: null });
    const bad = [null, "x", {}, { camera: CAM }, { camera: { ...CAM, w: 0.01 }, action: null }, { camera: { ...CAM, x: 0.9 }, action: null }, { camera: null, action: { x: -0.1, y: 0, w: 0.5, h: 0.5 } }, { camera: null, action: { x: 0, y: 0, w: "1", h: 1 } }, { camera: null, action: { x: 0, y: 0, w: NaN, h: 1 } }];
    for (const v of bad) expect(parseFraming(v), JSON.stringify(v)).toBeNull();
  });
});
