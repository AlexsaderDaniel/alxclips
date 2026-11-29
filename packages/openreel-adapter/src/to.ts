import type { Asset, CaptionClip, MediaClip, Project, TextClip, TextStyle } from "@alx/project";
import { toPlacement, type Size } from "./placement";
import type { OpenReelProject, OrClip, OrMediaItem, OrSubtitle, OrTextClip, OrTrack, OrTransform } from "./types";

const sec = (ms: number) => ms / 1000;

const baseTransform = (): OrTransform => ({
  position: { x: 0, y: 0 },
  scale: { x: 1, y: 1 },
  rotation: 0,
  anchor: { x: 0.5, y: 0.5 },
  opacity: 1,
});

function mediaClip(c: MediaClip, trackId: string, asset: Asset | undefined, out: Size): OrClip {
  const t = baseTransform();
  t.fitMode = c.transform?.fit ?? "cover";
  const crop = c.transform?.crop;
  if (crop) t.crop = { x: crop.x, y: crop.y, width: crop.w, height: crop.h };
  const frame = c.transform?.frame;
  if (frame && asset?.width && asset.height) Object.assign(t, toPlacement(frame, crop ?? { x: 0, y: 0, w: 1, h: 1 }, { width: asset.width, height: asset.height }, out));
  const speed = c.speed ?? 1;
  return {
    id: c.id,
    mediaId: c.assetId,
    trackId,
    startTime: sec(c.startMs),
    duration: sec(Math.round((c.outMs - c.inMs) / speed)),
    inPoint: sec(c.inMs),
    outPoint: sec(c.outMs),
    effects: [],
    audioEffects: [],
    transform: t,
    volume: c.volume ?? 1,
    keyframes: [],
    speed,
    ...(c.fadeInMs || c.fadeOutMs ? { fade: { fadeIn: sec(c.fadeInMs ?? 0), fadeOut: sec(c.fadeOutMs ?? 0) } } : {}),
  };
}

const position = (y: number | undefined) => (y === undefined ? "bottom" : y < 0.33 ? "top" : y > 0.66 ? "bottom" : "center");

function subtitles(c: CaptionClip, trackId: string, frameH: number): OrSubtitle[] {
  const s = c.style ?? {};
  return c.cues.map((q, i) => ({
    id: `${c.id}:${i}`,
    text: q.text,
    startTime: sec(c.startMs + q.startMs),
    endTime: sec(c.startMs + q.endMs),
    ...(q.words
      ? { words: q.words.map((w) => ({ text: w.text, startTime: sec(c.startMs + w.startMs), endTime: sec(c.startMs + w.endMs) })) }
      : {}),
    ...(c.language ? { language: c.language } : {}),
    captionTrackId: trackId,
    style: {
      fontFamily: s.fontFamily ?? "Inter",
      fontSize: Math.round((s.fontSize ?? 0.05) * frameH),
      color: s.color ?? "#FFFFFF",
      backgroundColor: s.backgroundColor ?? "rgba(0,0,0,0)",
      position: position(s.y),
      ...(s.strokeColor ? { strokeColor: s.strokeColor } : {}),
      ...(s.strokeWidth ? { strokeWidth: s.strokeWidth } : {}),
      ...(s.highlightColor ? { highlightColor: s.highlightColor } : {}),
    },
  }));
}

function textStyle(s: TextStyle | undefined, frameH: number): Record<string, unknown> {
  return {
    fontFamily: s?.fontFamily ?? "Inter",
    fontSize: Math.round((s?.fontSize ?? 0.05) * frameH),
    fontWeight: 700,
    fontStyle: "normal",
    color: s?.color ?? "#FFFFFF",
    textAlign: s?.align ?? "center",
    verticalAlign: "middle",
    lineHeight: 1.2,
    letterSpacing: 0,
    ...(s?.backgroundColor ? { backgroundColor: s.backgroundColor } : {}),
    ...(s?.strokeColor ? { strokeColor: s.strokeColor } : {}),
    ...(s?.strokeWidth ? { strokeWidth: s.strokeWidth } : {}),
  };
}

function textClip(c: TextClip, trackId: string, frameH: number): OrTextClip {
  const t = baseTransform();
  t.position = { x: c.style?.x ?? 0.5, y: c.style?.y ?? 0.5 };
  return {
    id: c.id,
    trackId,
    startTime: sec(c.startMs),
    duration: sec(c.durationMs),
    text: c.text,
    style: textStyle(c.style, frameH),
    transform: t,
    keyframes: [],
  };
}

/** Projeto ALXclips → projeto do OpenReel (sem os bytes da mídia: itens ficam como placeholders). */
export function toOpenReel(p: Project): OpenReelProject {
  const H = p.format.height;
  const items: OrMediaItem[] = p.assets.map((a) => ({
    id: a.id,
    name: a.storageKey.split("/").pop() ?? a.id,
    type: a.kind,
    fileHandle: null,
    blob: null,
    thumbnailUrl: null,
    waveformData: null,
    isPlaceholder: true,
    metadata: {
      duration: sec(a.durationMs ?? 0),
      width: a.width ?? 0,
      height: a.height ?? 0,
      frameRate: p.format.fps,
      codec: "",
      sampleRate: 48000,
      channels: 2,
      fileSize: 0,
      hasAudio: a.hasAudio ?? true,
      hasVideo: a.kind === "video",
    },
  }));
  const tracks: OrTrack[] = [];
  const subs: OrSubtitle[] = [];
  const texts: OrTextClip[] = [];
  let end = 0;
  for (const t of p.tracks) {
    const clips: OrClip[] = [];
    for (const c of t.clips) {
      if (c.type === "media") {
        clips.push(mediaClip(c, t.id, p.assets.find((a) => a.id === c.assetId), p.format));
        end = Math.max(end, sec(c.startMs + Math.round((c.outMs - c.inMs) / (c.speed ?? 1))));
      } else if (c.type === "text") {
        texts.push(textClip(c, t.id, H));
        end = Math.max(end, sec(c.startMs + c.durationMs));
      } else {
        subs.push(...subtitles(c, t.id, H));
        end = Math.max(end, sec(c.startMs + c.durationMs));
      }
    }
    tracks.push({
      id: t.id,
      type: t.kind === "video" || t.kind === "audio" ? t.kind : "text",
      ...(t.kind === "caption" ? { role: "captions" as const } : {}),
      name: t.name,
      clips,
      transitions: [],
      locked: t.locked,
      hidden: false,
      muted: t.muted,
      solo: false,
    });
  }
  const now = Date.parse(p.meta.createdAt) || 0;
  return {
    id: p.id,
    name: p.meta.origin?.channel ?? "Corte",
    createdAt: now,
    modifiedAt: now,
    settings: { width: p.format.width, height: p.format.height, frameRate: p.format.fps, sampleRate: 48000, channels: 2 },
    mediaLibrary: { items },
    timeline: { tracks, subtitles: subs, duration: end, markers: [] },
    textClips: texts,
    motionCompositions: [],
    motionInstances: [],
  };
}
