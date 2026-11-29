/**
 * Formato de um corte (vertical ou horizontal) e o enquadramento da facecam. Puro: o site, o worker e o editor usam o mesmo.
 * O arquivo do corte é a tela inteira da live; cada camada diz o que recorta (`crop`, na fonte) e onde fica (`frame`, na saída).
 */
import type { Crop, MediaClip, Project, Track } from "./types";

export type { Crop };

/** Caixas marcadas sobre o quadro da live (0..1). Sem câmera, `camera` é null; sem caixa de ação, vale o centro. */
export type Framing = { camera: Crop | null; action: Crop | null };
export const CAMERA_TRACK_ID = "t_camera";
export const MIN_BOX = 0.05;
/** A parte da câmera ocupa entre 25% e 50% da altura, conforme o formato da caixa. */
const CAMERA_SHARE = { min: 0.25, max: 0.5 };

type Size = { width: number; height: number };
const FULL: Crop = { x: 0, y: 0, w: 1, h: 1 };
const r6 = (v: number) => Math.round(v * 1e6) / 1e6;

function parseBox(v: unknown): Crop | null {
  const b = v as Partial<Crop> | null;
  if (!b || ![b.x, b.y, b.w, b.h].every((n) => typeof n === "number" && Number.isFinite(n))) return null;
  const { x, y, w, h } = b as Crop;
  if (x < 0 || y < 0 || w < MIN_BOX || h < MIN_BOX || x + w > 1.000001 || y + h > 1.000001) return null;
  return { x, y, w, h };
}

/** Enquadramento vindo de fora (tela ou banco), ou null se estiver errado. */
export function parseFraming(v: unknown): Framing | null {
  if (!v || typeof v !== "object" || !("camera" in v) || !("action" in v)) return null;
  const o = v as { camera: unknown; action: unknown };
  const camera = o.camera === null ? null : parseBox(o.camera);
  const action = o.action === null ? null : parseBox(o.action);
  if ((o.camera !== null && !camera) || (o.action !== null && !action)) return null;
  return { camera, action };
}

/** O maior recorte com a proporção pedida (em pixels) que cabe dentro da caixa, centrado nela. */
export function fitAspect(box: Crop, aspect: number, src: Size): Crop {
  const bw = box.w * src.width;
  const bh = box.h * src.height;
  const w = bw / bh > aspect ? bh * aspect : bw;
  const h = bw / bh > aspect ? bh : bw / aspect;
  return { x: r6(box.x + (bw - w) / 2 / src.width), y: r6(box.y + (bh - h) / 2 / src.height), w: r6(w / src.width), h: r6(h / src.height) };
}

export type Layer = { crop: Crop; frame?: Crop };
export type Layout = { action: Layer; camera: Required<Layer> | null };

/** O que cada camada recorta e onde fica, para uma saída `out`. Horizontal é sempre a tela inteira. */
export function framingLayout(src: Size, out: Size, framing: Framing | null): Layout {
  if (out.width >= out.height) return { action: { crop: FULL }, camera: null };
  const action = framing?.action ?? FULL;
  const cam = framing?.camera;
  if (!cam) return { action: { crop: fitAspect(action, out.width / out.height, src) }, camera: null };
  const wanted = out.width / ((cam.w * src.width) / (cam.h * src.height));
  const camH = Math.round(Math.min(out.height * CAMERA_SHARE.max, Math.max(out.height * CAMERA_SHARE.min, wanted)) / 2) * 2;
  const split = r6(camH / out.height);
  return {
    camera: { crop: fitAspect(cam, out.width / camH, src), frame: { x: 0, y: 0, w: 1, h: split } },
    action: { crop: fitAspect(action, out.width / (out.height - camH), src), frame: { x: 0, y: split, w: 1, h: r6(1 - split) } },
  };
}

/** O vídeo da live dentro do projeto (os outros são arquivos que a pessoa enviou). */
export const mainAsset = (p: Project) => p.assets.find((a) => a.origin === "live_buffer" || a.origin === "twitch_clip");

/** Põe o clipe no recorte e no lugar da camada, sem as posições antigas. */
function placed(c: MediaClip, layer: Layer): MediaClip {
  const { crop: _c, frame: _f, scale: _s, offsetX: _x, offsetY: _y, ...rest } = c.transform ?? {};
  return { ...c, transform: { ...rest, fit: "cover", ...layer } };
}

/**
 * Troca o formato do corte e refaz o enquadramento do vídeo da live. Cortes no tempo, textos e músicas ficam; a camada
 * da câmera é recriada a partir da trilha principal (por isso reaplicar a realinha). O enquadramento fica em `ext.framing`.
 */
export function applyFraming(p: Project, aspect: "9:16" | "16:9", framing: Framing | null): Project {
  const asset = mainAsset(p);
  if (!asset?.width || !asset.height) return p;
  const short = Math.min(p.format.width, p.format.height);
  const long = Math.round((short * 16) / 9);
  const format = { ...p.format, aspect, ...(aspect === "9:16" ? { width: short, height: long } : { width: long, height: short }) };
  const layout = framingLayout({ width: asset.width, height: asset.height }, format, framing);

  const isMain = (c: Track["clips"][number]): c is MediaClip => c.type === "media" && c.assetId === asset.id;
  const base = p.tracks.filter((t) => t.id !== CAMERA_TRACK_ID);
  const main = base.find((t) => t.kind === "video" && t.clips.some(isMain));
  const tracks = base.flatMap((t): Track[] => {
    if (t.kind !== "video") return [t];
    const next: Track = { ...t, clips: t.clips.map((c) => (isMain(c) ? placed(c, layout.action) : c)) };
    if (t !== main || !layout.camera) return [next];
    const camera = layout.camera;
    return [next, {
      id: CAMERA_TRACK_ID, kind: "video", name: "Câmera", muted: true, locked: false,
      clips: t.clips.filter(isMain).map((c) => placed({ ...c, id: `cam_${c.id}`.slice(0, 64) }, camera)),
    }];
  });
  const { framing: _old, ...ext } = (p.ext ?? {}) as Record<string, unknown>;
  if (framing) ext.framing = framing;
  const { ext: _e, ...rest } = p;
  return { ...rest, format, tracks, ...(Object.keys(ext).length ? { ext } : {}) };
}

/** Saindo do vertical pelo editor: tira a camada da câmera e o vídeo volta inteiro. */
export function removeCamera(p: Project): Project {
  if (!p.tracks.some((t) => t.id === CAMERA_TRACK_ID)) return p;
  return {
    ...p,
    tracks: p.tracks.filter((t) => t.id !== CAMERA_TRACK_ID).map((t) => ({
      ...t,
      clips: t.clips.map((c) => {
        if (c.type !== "media" || !c.transform?.frame) return c;
        const { frame: _f, crop: _c, ...transform } = c.transform;
        return { ...c, transform };
      }),
    })),
  };
}
