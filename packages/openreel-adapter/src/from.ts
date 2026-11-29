import type { CaptionClip, Clip, MediaClip, Project, TextClip, Track } from "@alx/project";
import { fromPlacement } from "./placement";
import type { OpenReelProject, OrClip, OrSubtitle } from "./types";

const ms = (s: number) => Math.round(s * 1000);
const USER = { kind: "user" as const, actor: "user" };
const EPS = 1e-9;

function applyMedia(o: OrClip, base: MediaClip | undefined): MediaClip {
  const speed = o.speed ?? 1;
  const c: MediaClip = base
    ? { ...base }
    : { type: "media", id: o.id, assetId: o.mediaId, startMs: 0, inMs: 0, outMs: 1, createdBy: USER };
  c.startMs = ms(o.startTime);
  c.inMs = ms(o.inPoint);
  c.outMs = ms(o.outPoint);
  if (Math.abs(speed - (base?.speed ?? 1)) > EPS) c.speed = speed;
  if (Math.abs(o.volume - (base?.volume ?? 1)) > EPS) c.volume = o.volume;
  const fi = ms(o.fade?.fadeIn ?? 0);
  const fo = ms(o.fade?.fadeOut ?? 0);
  if (fi !== (base?.fadeInMs ?? 0)) {
    if (fi) c.fadeInMs = fi;
    else delete c.fadeInMs;
  }
  if (fo !== (base?.fadeOutMs ?? 0)) {
    if (fo) c.fadeOutMs = fo;
    else delete c.fadeOutMs;
  }
  const crop = o.transform.crop;
  const t = { ...(base?.transform ?? {}) };
  if (crop) t.crop = { x: crop.x, y: crop.y, w: crop.width, h: crop.height };
  else delete t.crop;
  if (Object.keys(t).length) c.transform = t;
  else delete c.transform;
  return c;
}

/**
 * Camada com lugar na tela (câmera/ação): mover ou redimensionar no editor vira o novo lugar. Vale para quem já tinha e
 * para pedaços novos (dividir) do mesmo vídeo; os demais clipes continuam ignorando a posição.
 */
function applyPlacement(o: OrClip, c: MediaClip, base: MediaClip | undefined, doc: Project): void {
  const placed = base ? base.transform?.frame !== undefined : doc.tracks.some((t) => t.clips.some((x) => x.type === "media" && x.assetId === c.assetId && x.transform?.frame));
  const asset = doc.assets.find((a) => a.id === c.assetId);
  if (!placed || !asset?.width || !asset.height) return;
  const p = o.transform.position;
  const moved = Math.abs(p.x) > 0.5 || Math.abs(p.y) > 0.5 || Math.abs(o.transform.scale.x - 1) > 1e-3 || Math.abs(o.transform.scale.y - 1) > 1e-3;
  if (!base && !moved) return;
  const next = fromPlacement(o.transform, c.transform?.crop ?? { x: 0, y: 0, w: 1, h: 1 }, { width: asset.width, height: asset.height }, doc.format);
  const old = base?.transform?.frame;
  // diferença de arredondamento não é edição: senão abrir o editor já salvava
  const same = old && (["x", "y", "w", "h"] as const).every((k) => Math.abs(old[k] - next[k]) < 0.001);
  c.transform = { ...c.transform, frame: same ? old : next };
}

/** Traz de volta as edições do OpenReel sobre o projeto base; o que o OpenReel tem e nós não, sai com aviso. */
export function fromOpenReel(o: OpenReelProject, base: Project): { project: Project; warnings: string[] } {
  const warnings: string[] = [];
  const assetIds = new Set(base.assets.map((a) => a.id));
  const baseTracks = new Map(base.tracks.map((t) => [t.id, t]));
  const baseClip = (id: string): Clip | undefined => base.tracks.flatMap((t) => t.clips).find((c) => c.id === id);
  const subsByTrack = new Map<string, OrSubtitle[]>();
  for (const s of o.timeline.subtitles) {
    const k = s.captionTrackId ?? "";
    subsByTrack.set(k, [...(subsByTrack.get(k) ?? []), s]);
  }

  const tracks: Track[] = [];
  for (const ot of o.timeline.tracks) {
    const bt = baseTracks.get(ot.id);
    if (!bt && ot.type !== "video" && ot.type !== "audio" && ot.type !== "text") {
      warnings.push(`Trilha "${ot.name}" (${ot.type}) não tem equivalente e foi descartada.`);
      continue;
    }
    const kind: Track["kind"] =
      bt?.kind ?? (ot.type === "text" ? (ot.role === "captions" ? "caption" : "text") : (ot.type as "video" | "audio"));
    const clips: Clip[] = [];

    for (const oc of ot.clips) {
      if (oc.effects.length) warnings.push(`Efeitos do clipe ${oc.id} não são suportados e foram descartados.`);
      if (oc.keyframes.length) warnings.push(`Keyframes do clipe ${oc.id} não são suportados e foram descartados.`);
      if (!assetIds.has(oc.mediaId)) {
        warnings.push(`O clipe ${oc.id} usa uma mídia desconhecida e foi descartado.`);
        continue;
      }
      const b = baseClip(oc.id);
      const prev = b?.type === "media" ? b : undefined;
      const clip = applyMedia(oc, prev);
      applyPlacement(oc, clip, prev, base);
      clips.push(clip);
    }

    if (kind === "text") {
      for (const tc of o.textClips ?? []) {
        if (tc.trackId !== ot.id) continue;
        const b = baseClip(tc.id);
        const prev = b?.type === "text" ? b : undefined;
        const c: TextClip = prev
          ? { ...prev, startMs: ms(tc.startTime), durationMs: ms(tc.duration), text: tc.text }
          : { type: "text", id: tc.id, startMs: ms(tc.startTime), durationMs: ms(tc.duration), text: tc.text, createdBy: USER };
        clips.push(c);
      }
    }

    if (kind === "caption") {
      const subs = subsByTrack.get(ot.id) ?? [];
      const used = new Set<string>();
      for (const bc of bt?.clips ?? []) {
        if (bc.type !== "caption") continue;
        const cues: CaptionClip["cues"] = [];
        bc.cues.forEach((q, i) => {
          const s = subs.find((x) => x.id === `${bc.id}:${i}`);
          if (!s) return;
          used.add(s.id);
          cues.push({
            startMs: ms(s.startTime) - bc.startMs,
            endMs: ms(s.endTime) - bc.startMs,
            text: s.text,
            ...(q.words && s.text === q.text ? { words: q.words } : {}),
          });
        });
        if (cues.length) clips.push({ ...bc, cues, durationMs: Math.max(bc.durationMs, ...cues.map((c) => c.endMs)) });
      }
      for (const s of subs) {
        if (used.has(s.id)) continue;
        const dur = Math.max(1, ms(s.endTime) - ms(s.startTime));
        clips.push({
          type: "caption",
          id: `cap_${s.id.replace(/[^a-zA-Z0-9_-]/g, "_")}`.slice(0, 64),
          startMs: ms(s.startTime),
          durationMs: dur,
          cues: [{ startMs: 0, endMs: dur, text: s.text }],
          createdBy: USER,
        });
      }
    }

    tracks.push({ id: ot.id, kind, name: ot.name, muted: ot.muted, locked: ot.locked, clips });
  }

  for (const k of ["shapeClips", "svgClips", "stickerClips", "adjustmentLayers", "masks"] as const) {
    const v = (o as unknown as Record<string, unknown[] | undefined>)[k];
    if (v?.length) warnings.push(`${v.length} item(ns) de "${k}" não têm equivalente e foram descartados.`);
  }
  return { project: { ...base, tracks }, warnings };
}
