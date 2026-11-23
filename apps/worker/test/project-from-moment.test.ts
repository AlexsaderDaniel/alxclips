import { describe, expect, it } from "vitest";
import { validateProject } from "@alx/project";
import { buildProjectFromMoment } from "../src/cutter/project-from-moment";

const moment = {
  id: "8a1c2e90-1b3d-4a77-8d0e-2f6c7a9b1c3d",
  monitorId: "c3d4e5f6-0a1b-4c2d-9e3f-4a5b6c7d8e9f",
  channel: "canal_x",
  channelId: "141981764",
  reason: "chat_spike",
  score: 0.82,
  signals: { msgsPerSec: 14.2 },
};
const asset = { id: "a0000000-0000-4000-8000-000000000001", storageKey: "cuts/u1/a1.mp4", durationMs: 30_000, width: 1920, height: 1080, marginBeforeMs: 5000, marginAfterMs: 5000 };
const profile = { aspect: "9:16" as const, padBeforeMs: 12000, padAfterMs: 8000 };

describe("buildProjectFromMoment", () => {
  it("1920x1080 em 9:16 centraliza o recorte e passa na validação", () => {
    const p = buildProjectFromMoment(moment, asset, profile);
    const clip = p.tracks[0]!.clips[0] as { crop?: unknown; transform: { crop: { x: number; y: number; w: number; h: number } } };
    expect(clip.transform.crop.w).toBeCloseTo(0.31640625, 8);
    expect(clip.transform.crop.x).toBeCloseTo(0.341796875, 8);
    expect(clip.transform.crop.y).toBe(0);
    expect(clip.transform.crop.h).toBe(1);
    expect(p.format).toEqual({ aspect: "9:16", width: 1080, height: 1920, fps: 30 });
    expect(validateProject(p).ok).toBe(true);
  });

  it("o clipe começa depois da margem e termina antes da margem final (dá para ajustar para fora)", () => {
    const p = buildProjectFromMoment(moment, asset, profile);
    const c = p.tracks[0]!.clips[0] as { inMs: number; outMs: number; startMs: number };
    expect([c.startMs, c.inMs, c.outMs]).toEqual([0, 5000, 25_000]);
  });

  it("meta guarda origem, motivo, pontuação e sinais; clipe e projeto saem da IA", () => {
    const p = buildProjectFromMoment(moment, asset, profile);
    expect(p.meta.origin).toEqual({ kind: "live_moment", momentId: moment.id, monitorId: moment.monitorId, platform: "twitch", channel: "canal_x" });
    expect(p.meta.score).toBe(0.82);
    expect(p.meta.reason).toBe("chat_spike");
    expect(p.meta.signals).toEqual({ msgsPerSec: 14.2 });
    const c = p.tracks[0]!.clips[0]!;
    expect(c.createdBy).toEqual({ kind: "ai", actor: "live-monitor@1", params: { profile: "9:16", padBeforeMs: 12000, padAfterMs: 8000 } });
    expect(p.assets[0]).toMatchObject({ id: asset.id, storageKey: asset.storageKey, origin: "live_buffer", provenance: { platform: "twitch", channelId: "141981764" } });
  });

  it("16:9 mantém o quadro inteiro e formato 1920x1080", () => {
    const p = buildProjectFromMoment(moment, asset, { ...profile, aspect: "16:9" });
    expect((p.tracks[0]!.clips[0] as any).transform.crop).toEqual({ x: 0, y: 0, w: 1, h: 1 });
    expect(p.format).toMatchObject({ aspect: "16:9", width: 1920, height: 1080 });
  });

  it("origem vertical (mais estreita que 9:16) não gera recorte maior que o quadro", () => {
    const p = buildProjectFromMoment(moment, { ...asset, width: 540, height: 1280 }, profile);
    const crop = (p.tracks[0]!.clips[0] as any).transform.crop;
    expect(crop.w).toBeLessThanOrEqual(1);
    expect(crop.h).toBeLessThanOrEqual(1);
    expect(crop.x + crop.w).toBeLessThanOrEqual(1 + 1e-9);
    expect(crop.y + crop.h).toBeLessThanOrEqual(1 + 1e-9);
    expect(validateProject(p).ok).toBe(true);
  });

  it("motivo desconhecido cai em 'manual', que o schema aceita", () => {
    const p = buildProjectFromMoment({ ...moment, reason: "algo_novo" }, asset, profile);
    expect(p.meta.reason).toBe("manual");
    expect(validateProject(p).ok).toBe(true);
  });
});