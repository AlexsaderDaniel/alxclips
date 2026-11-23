import { randomUUID } from "node:crypto";
import type { Crop, Project } from "@alx/project";

export type MomentInfo = {
  id: string;
  monitorId: string;
  channel: string;
  channelId: string;
  reason: string;
  score: number;
  signals: object;
};
export type CutAsset = {
  id: string;
  storageKey: string;
  durationMs: number;
  width: number;
  height: number;
  marginBeforeMs: number;
  /** Folga depois do fim do momento (padrão: a mesma de antes). */
  marginAfterMs?: number;
  /** Padrão: live_buffer (modo B). O modo A usa twitch_clip. */
  origin?: "live_buffer" | "twitch_clip";
  clipId?: string;
};
export type CutProfileInfo = { aspect: "9:16" | "16:9"; padBeforeMs: number; padAfterMs: number };

const REASONS = new Set(["chat_spike", "laughter", "scream", "hype", "manual"]);

/** Recorte central para o formato pedido, normalizado 0..1 sobre o vídeo de origem. */
export function centerCrop(width: number, height: number, aspect: "9:16" | "16:9"): Crop {
  if (aspect === "16:9") return { x: 0, y: 0, w: 1, h: 1 };
  const w = (height * 9) / 16 / width;
  if (w <= 1) return { x: (1 - w) / 2, y: 0, w, h: 1 };
  // origem mais estreita que 9:16: corta em altura em vez de largura
  const h = (width * 16) / 9 / height;
  return { x: 0, y: (1 - h) / 2, w: 1, h };
}

export function buildProjectFromMoment(m: MomentInfo, asset: CutAsset, profile: CutProfileInfo, now: () => Date = () => new Date()): Project {
  const vertical = profile.aspect === "9:16";
  const marginAfter = asset.marginAfterMs ?? asset.marginBeforeMs;
  const createdBy = {
    kind: "ai" as const,
    actor: "live-monitor@1",
    params: { profile: profile.aspect, padBeforeMs: profile.padBeforeMs, padAfterMs: profile.padAfterMs },
  };
  return {
    schemaVersion: "1.0.0",
    minReaderVersion: "1.0.0",
    id: randomUUID(),
    revision: 1,
    format: vertical ? { aspect: "9:16", width: 1080, height: 1920, fps: 30 } : { aspect: "16:9", width: 1920, height: 1080, fps: 30 },
    assets: [
      {
        id: asset.id,
        kind: "video",
        origin: asset.origin ?? "live_buffer",
        storageKey: asset.storageKey,
        durationMs: asset.durationMs,
        width: asset.width,
        height: asset.height,
        hasAudio: true,
        provenance: {
          platform: "twitch",
          channelId: m.channelId,
          capturedAt: now().toISOString(),
          ...(asset.clipId ? { clipId: asset.clipId } : {}),
        },
        createdBy: { kind: "system", actor: "cutter@1" },
      },
    ],
    tracks: [
      {
        id: "t_video",
        kind: "video",
        name: "Vídeo",
        muted: false,
        locked: false,
        clips: [
          {
            type: "media",
            id: "c_main",
            assetId: asset.id,
            startMs: 0,
            inMs: asset.marginBeforeMs,
            outMs: Math.max(asset.marginBeforeMs + 1, asset.durationMs - marginAfter),
            speed: 1,
            volume: 1,
            transform: { fit: "cover", crop: centerCrop(asset.width, asset.height, profile.aspect) },
            createdBy,
          },
        ],
      },
    ],
    meta: {
      createdBy: { kind: "ai", actor: "live-monitor@1" },
      createdAt: now().toISOString(),
      origin: { kind: "live_moment", momentId: m.id, monitorId: m.monitorId, platform: "twitch", channel: m.channel },
      reason: (REASONS.has(m.reason) ? m.reason : "manual") as "chat_spike",
      score: Math.min(1, Math.max(0, m.score)),
      signals: m.signals as Record<string, unknown>,
    },
  };
}