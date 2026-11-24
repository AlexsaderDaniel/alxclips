/** Recorte mínimo dos tipos do OpenReel (packages/core/src/types e text/types), só o que o adaptador toca. */
export type OrTransform = {
  position: { x: number; y: number };
  scale: { x: number; y: number };
  rotation: number;
  anchor: { x: number; y: number };
  opacity: number;
  fitMode?: "contain" | "cover" | "stretch" | "none";
  crop?: { x: number; y: number; width: number; height: number };
};

export type OrClip = {
  id: string;
  mediaId: string;
  trackId: string;
  startTime: number;
  duration: number;
  inPoint: number;
  outPoint: number;
  effects: { id: string; type: string; params: Record<string, unknown>; enabled: boolean }[];
  audioEffects: unknown[];
  transform: OrTransform;
  volume: number;
  fade?: { fadeIn: number; fadeOut: number };
  keyframes: unknown[];
  speed?: number;
};

export type OrTrack = {
  id: string;
  type: "video" | "audio" | "image" | "text" | "graphics";
  role?: "general" | "captions" | "dialogue" | "music" | "effects" | "ambience";
  name: string;
  clips: OrClip[];
  transitions: unknown[];
  locked: boolean;
  hidden: boolean;
  muted: boolean;
  solo: boolean;
};

export type OrSubtitle = {
  id: string;
  text: string;
  startTime: number;
  endTime: number;
  words?: { text: string; startTime: number; endTime: number }[];
  language?: string;
  captionTrackId?: string;
  style?: Record<string, unknown>;
};

export type OrTextClip = {
  id: string;
  trackId: string;
  startTime: number;
  duration: number;
  text: string;
  style: Record<string, unknown>;
  transform: OrTransform;
  keyframes: unknown[];
};

export type OrMediaItem = {
  id: string;
  name: string;
  type: "video" | "audio" | "image";
  fileHandle: null;
  blob: null;
  metadata: {
    duration: number;
    width: number;
    height: number;
    frameRate: number;
    codec: string;
    sampleRate: number;
    channels: number;
    fileSize: number;
    hasAudio?: boolean;
    hasVideo?: boolean;
  };
  thumbnailUrl: null;
  waveformData: null;
  /** Sem os bytes: a ponte do editor baixa o arquivo e o encaixa pelo mesmo id. */
  isPlaceholder: true;
};

export type OpenReelProject = {
  id: string;
  name: string;
  createdAt: number;
  modifiedAt: number;
  settings: { width: number; height: number; frameRate: number; sampleRate: number; channels: number };
  mediaLibrary: { items: OrMediaItem[] };
  timeline: { tracks: OrTrack[]; subtitles: OrSubtitle[]; duration: number; markers: unknown[] };
  textClips?: OrTextClip[];
  motionCompositions: unknown[];
  motionInstances: unknown[];
};
