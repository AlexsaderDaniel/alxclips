export type CreatedBy = { kind: "ai" | "user" | "system"; actor: string; params?: Record<string, unknown> };
export type Aspect = "9:16" | "16:9" | "1:1" | "4:5";
export const ASPECTS: readonly Aspect[] = ["9:16", "16:9", "1:1", "4:5"];
export type Format = { aspect: Aspect; width: number; height: number; fps: 24 | 25 | 30 | 60 };
/** Qualidade da exportação (x264): rápida gera arquivo menor e mais depressa; alta gasta mais tempo para ficar mais nítida. */
export type ExportQuality = "rapida" | "equilibrada" | "alta";
export const EXPORT_QUALITIES: readonly ExportQuality[] = ["rapida", "equilibrada", "alta"];
export type Crop = { x: number; y: number; w: number; h: number };
export type Transform = {
  fit?: "cover" | "contain";
  crop?: Crop;
  /** Lugar da camada na tela final, em frações (pode passar de 0..1 se arrastada para fora). Sem ele, ocupa a tela toda. */
  frame?: Crop;
  scale?: number;
  offsetX?: number;
  offsetY?: number;
  rotationDeg?: number;
  opacity?: number;
};
export type Asset = {
  id: string;
  kind: "video" | "audio" | "image";
  origin: "live_buffer" | "twitch_clip" | "upload" | "tts" | "ai_image" | "ai_video";
  storageKey: string;
  durationMs?: number;
  width?: number;
  height?: number;
  hasAudio?: boolean;
  provenance?: {
    platform?: "twitch";
    channelId?: string;
    streamId?: string;
    clipId?: string;
    vodOffsetMs?: number;
    capturedAt?: string;
  };
  createdBy: CreatedBy;
};
export type TextStyle = {
  fontFamily?: string;
  fontSize?: number;
  color?: string;
  backgroundColor?: string;
  strokeColor?: string;
  strokeWidth?: number;
  highlightColor?: string;
  x?: number;
  y?: number;
  align?: "left" | "center" | "right";
};
export type MediaClip = {
  type: "media";
  id: string;
  assetId: string;
  startMs: number;
  inMs: number;
  outMs: number;
  speed?: number;
  volume?: number;
  fadeInMs?: number;
  fadeOutMs?: number;
  transform?: Transform;
  createdBy: CreatedBy;
};
export type TextClip = {
  type: "text";
  id: string;
  startMs: number;
  durationMs: number;
  text: string;
  style?: TextStyle;
  createdBy: CreatedBy;
};
export type CaptionWord = { text: string; startMs: number; endMs: number };
export type CaptionCue = { startMs: number; endMs: number; text: string; words?: CaptionWord[] };
export type CaptionClip = {
  type: "caption";
  id: string;
  startMs: number;
  durationMs: number;
  language?: string;
  animation?: "none" | "word-highlight" | "karaoke";
  style?: TextStyle;
  cues: CaptionCue[];
  createdBy: CreatedBy;
};
export type Clip = MediaClip | TextClip | CaptionClip;
export type Track = {
  id: string;
  kind: "video" | "audio" | "text" | "caption";
  name: string;
  muted: boolean;
  locked: boolean;
  clips: Clip[];
};
export type ProjectMeta = {
  createdBy: CreatedBy;
  createdAt: string;
  origin?: {
    kind?: "live_moment" | "manual" | "script";
    momentId?: string;
    monitorId?: string;
    platform?: "twitch";
    channel?: string;
  };
  reason?: "chat_spike" | "laughter" | "scream" | "hype" | "manual";
  score?: number;
  signals?: Record<string, unknown>;
};
export type Project = {
  schemaVersion: string;
  minReaderVersion: string;
  id: string;
  revision: number;
  format: Format;
  assets: Asset[];
  tracks: Track[];
  meta: ProjectMeta;
  ext?: Record<string, unknown>;
};
