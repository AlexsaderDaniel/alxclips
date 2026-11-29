import type { CaptionClip, Crop, ExportQuality, MediaClip, Project, TextClip, TextStyle } from "@alx/project";
import { filterPath } from "./escape";

export class ProjectEmptyError extends Error {
  constructor() {
    super("O projeto não tem nenhum clipe para renderizar.");
    this.name = "ProjectEmptyError";
  }
}

/** Preset e crf do x264 por qualidade (a equilibrada é a de sempre). */
const ENCODING: Record<ExportQuality, { preset: string; crf: string }> = {
  rapida: { preset: "veryfast", crf: "26" },
  equilibrada: { preset: "veryfast", crf: "20" },
  alta: { preset: "medium", crf: "17" },
};

export type PlanOptions = {
  quality?: ExportQuality;
  /** Fonte (TTF/OTF) usada nos textos. Padrão: variável FONT_PATH ou uma fonte do sistema. */
  fontPath?: string;
  /** Pasta onde o chamador grava os `textFiles` antes de rodar o ffmpeg. */
  workDir?: string;
};

export type FfmpegPlan = {
  args: string[];
  durationMs: number;
  /** nome do arquivo -> conteúdo (textos de legenda e título; o chamador grava em workDir). */
  textFiles: Record<string, string>;
  /** assetId -> índice da entrada (-i) correspondente. */
  inputs: string[];
};

const defaultFont = () =>
  process.env.FONT_PATH ??
  (process.platform === "win32" ? "C:/Windows/Fonts/arialbd.ttf" : "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf");

const n = (v: number) => String(Math.round(v * 1e6) / 1e6);
const secs = (ms: number) => n(ms / 1000);
const even = (v: number) => Math.round(v / 2) * 2;
/**
 * Retângulo de uma camada em pixels pares (o yuv420p pede). As bordas são arredondadas, não os tamanhos: assim duas camadas
 * vizinhas se encaixam sem fresta em qualquer resolução.
 */
function rect(f: Crop, W: number, H: number) {
  const x = even(f.x * W);
  const y = even(f.y * H);
  return { x, y, w: Math.max(2, even((f.x + f.w) * W) - x), h: Math.max(2, even((f.y + f.h) * H) - y) };
}

function clipDurationMs(c: MediaClip): number {
  return Math.round((c.outMs - c.inMs) / (c.speed ?? 1));
}

const endOf = (c: MediaClip | TextClip | CaptionClip): number =>
  c.type === "media" ? c.startMs + clipDurationMs(c) : c.startMs + c.durationMs;

function hexColor(c: string | undefined, fallback: string): string {
  const s = c ?? fallback;
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return `0x${s.slice(1)}`;
  if (/^#[0-9a-fA-F]{8}$/.test(s)) return `0x${s.slice(1, 7)}@${n(parseInt(s.slice(7), 16) / 255)}`;
  return fallback;
}

/** Quebra o texto em linhas para caber na largura (drawtext não quebra sozinho). */
function wrap(text: string, maxChars: number): string {
  return text
    .split(/\r?\n/)
    .flatMap((line) => {
      const words = line.split(/\s+/).filter(Boolean);
      const lines: string[] = [];
      let cur = "";
      for (const w of words) {
        if (cur && (cur + " " + w).length > maxChars) {
          lines.push(cur);
          cur = w;
        } else cur = cur ? `${cur} ${w}` : w;
      }
      lines.push(cur);
      return lines;
    })
    .join("\n");
}

/** Cadeia de atempo: cada filtro aceita de 0,5 a 2. */
function atempoChain(speed: number): string[] {
  const out: string[] = [];
  let s = speed;
  while (s > 2) {
    out.push("atempo=2");
    s /= 2;
  }
  while (s < 0.5) {
    out.push("atempo=0.5");
    s /= 0.5;
  }
  if (Math.abs(s - 1) > 1e-9) out.push(`atempo=${n(s)}`);
  return out;
}

/** Duração do projeto (fim do último clipe), em ms; 0 se não há clipes. */
export function projectDurationMs(doc: Project): number {
  let d = 0;
  for (const t of doc.tracks) for (const c of t.clips) d = Math.max(d, endOf(c));
  return d;
}

/** Plano de render: função pura e determinística do projeto v1 em argumentos do ffmpeg. */
export function buildFfmpegPlan(doc: Project, resolve: (assetId: string) => string, o: PlanOptions = {}): FfmpegPlan {
  const { width: W, height: H, fps } = doc.format;
  const enc = ENCODING[o.quality ?? "equilibrada"];
  const font = o.fontPath ?? defaultFont();
  const work = (o.workDir ?? "work").replace(/\\/g, "/");

  let durationMs = 0;
  for (const t of doc.tracks) for (const c of t.clips) durationMs = Math.max(durationMs, endOf(c));
  if (durationMs <= 0) throw new ProjectEmptyError();
  const D = secs(durationMs);

  const inputs: string[] = [];
  const inputIndex = (assetId: string) => {
    let i = inputs.indexOf(assetId);
    if (i < 0) {
      inputs.push(assetId);
      i = inputs.length - 1;
    }
    return i;
  };
  const assets = new Map(doc.assets.map((a) => [a.id, a]));

  const chains: string[] = [];
  const textFiles: Record<string, string> = {};
  let vLabel = "base";
  chains.push(`color=c=black:s=${W}x${H}:r=${fps}:d=${D}[base]`);
  let vi = 0;
  let ai = 0;
  const audioLabels: string[] = [];

  const drawtext = (label: string, text: string, style: TextStyle | undefined, fromMs: number, toMs: number, next: string) => {
    const file = `text_${Object.keys(textFiles).length}.txt`;
    const fontPx = Math.max(8, Math.round((style?.fontSize ?? 0.05) * H));
    textFiles[file] = wrap(text, Math.max(8, Math.floor((W * 0.9) / (fontPx * 0.55))));
    const xf = style?.x ?? 0.5;
    const yf = style?.y ?? (style ? 0.5 : 0.78);
    const align = style?.align ?? "center";
    const x = align === "left" ? `w*${n(xf)}` : align === "right" ? `w*${n(xf)}-text_w` : `w*${n(xf)}-text_w/2`;
    const opts = [
      `fontfile=${filterPath(font)}`,
      `textfile=${filterPath(`${work}/${file}`)}`,
      "expansion=none",
      `fontsize=${fontPx}`,
      `fontcolor=${hexColor(style?.color, "0xFFFFFF")}`,
      `x=${x}`,
      `y=h*${n(yf)}-text_h/2`,
      "text_align=C",
      `enable='between(t,${secs(fromMs)},${secs(toMs)})'`,
    ];
    if (style?.strokeColor || style?.strokeWidth) {
      opts.push(`borderw=${n(style?.strokeWidth ?? 2)}`, `bordercolor=${hexColor(style?.strokeColor, "0x000000")}`);
    }
    if (style?.backgroundColor) opts.push("box=1", `boxcolor=${hexColor(style.backgroundColor, "0x000000")}`, "boxborderw=12");
    chains.push(`[${label}]drawtext=${opts.join(":")}[${next}]`);
    return next;
  };

  for (const track of doc.tracks) {
    for (const c of track.clips) {
      if (c.type === "media") {
        const asset = assets.get(c.assetId);
        const idx = inputIndex(c.assetId);
        const speed = c.speed ?? 1;
        if (track.kind === "video" && asset?.kind !== "audio") {
          const crop = c.transform?.crop;
          const f: string[] = [
            `trim=start=${secs(c.inMs)}:end=${secs(c.outMs)}`,
            `setpts=(PTS-STARTPTS)/${n(speed)}`,
          ];
          if (crop) f.push(`crop=w=iw*${n(crop.w)}:h=ih*${n(crop.h)}:x=iw*${n(crop.x)}:y=ih*${n(crop.y)}`);
          // camada com lugar próprio (câmera/ação): o recorte já tem a proporção do lugar
          const place = c.transform?.frame ? rect(c.transform.frame, W, H) : null;
          if (place) f.push(`scale=${place.w}:${place.h}`);
          else if (c.transform?.fit === "contain") f.push(`scale=${W}:${H}:force_original_aspect_ratio=decrease`, `pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=black`);
          else f.push(`scale=${W}:${H}:force_original_aspect_ratio=increase`, `crop=${W}:${H}`);
          f.push(`fps=${fps}`, "format=yuv420p", "setsar=1");
          const dur = clipDurationMs(c);
          if (c.fadeInMs) f.push(`fade=t=in:st=0:d=${secs(c.fadeInMs)}`);
          if (c.fadeOutMs) f.push(`fade=t=out:st=${secs(Math.max(0, dur - c.fadeOutMs))}:d=${secs(c.fadeOutMs)}`);
          f.push(`setpts=PTS+${secs(c.startMs)}/TB`);
          const lbl = `v${vi}`;
          chains.push(`[${idx}:v]${f.join(",")}[${lbl}]`);
          const next = `ov${vi}`;
          const at = place ? `x=${place.x}:y=${place.y}:` : "";
          chains.push(`[${vLabel}][${lbl}]overlay=${at}eof_action=pass:repeatlast=0:enable='between(t,${secs(c.startMs)},${secs(c.startMs + dur)})'[${next}]`);
          vLabel = next;
          vi++;
        }
        const hasAudio = asset ? asset.kind !== "image" && (asset.kind === "audio" || asset.hasAudio !== false) : false; // imagem nunca tem áudio
        if (!track.muted && hasAudio) {
          const f: string[] = [`atrim=start=${secs(c.inMs)}:end=${secs(c.outMs)}`, "asetpts=PTS-STARTPTS", ...atempoChain(speed)];
          const vol = c.volume ?? 1;
          if (Math.abs(vol - 1) > 1e-9) f.push(`volume=${n(vol)}`);
          const dur = clipDurationMs(c);
          if (c.fadeInMs) f.push(`afade=t=in:st=0:d=${secs(c.fadeInMs)}`);
          if (c.fadeOutMs) f.push(`afade=t=out:st=${secs(Math.max(0, dur - c.fadeOutMs))}:d=${secs(c.fadeOutMs)}`);
          f.push("aformat=sample_rates=48000:channel_layouts=stereo", `adelay=${c.startMs}|${c.startMs}`);
          const lbl = `a${ai++}`;
          chains.push(`[${idx}:a]${f.join(",")}[${lbl}]`);
          audioLabels.push(lbl);
        }
      } else if (c.type === "text") {
        vLabel = drawtext(vLabel, c.text, c.style, c.startMs, c.startMs + c.durationMs, `t${Object.keys(textFiles).length}`);
      } else {
        for (const q of c.cues) {
          vLabel = drawtext(vLabel, q.text, c.style, c.startMs + q.startMs, c.startMs + q.endMs, `t${Object.keys(textFiles).length}`);
        }
      }
    }
  }

  chains.push(`[${vLabel}]format=yuv420p[vout]`);
  // sempre há uma base de silêncio: o arquivo final tem trilha de áudio mesmo sem nenhum áudio de origem
  chains.push(`anullsrc=r=48000:cl=stereo,atrim=duration=${D}[silence]`);
  chains.push(`[silence]${audioLabels.map((l) => `[${l}]`).join("")}amix=inputs=${audioLabels.length + 1}:normalize=0:duration=first,atrim=duration=${D}[aout]`);

  const args = [
    "-hide_banner", "-loglevel", "error", "-y",
    // imagem é um quadro só: repete na taxa do projeto, e o trim do clipe corta o tempo que ela fica na tela
    ...inputs.flatMap((id) => [...(assets.get(id)?.kind === "image" ? ["-loop", "1", "-framerate", String(fps)] : []), "-i", resolve(id)]),
    "-filter_complex", chains.join(";"),
    "-map", "[vout]", "-map", "[aout]",
    "-c:v", "libx264", "-preset", enc.preset, "-crf", enc.crf, "-pix_fmt", "yuv420p", "-r", String(fps),
    "-c:a", "aac", "-b:a", "160k",
    "-movflags", "+faststart",
    "-t", D,
  ];
  return { args, durationMs, textFiles, inputs };
}
