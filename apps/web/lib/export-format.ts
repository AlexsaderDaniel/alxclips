/**
 * Opções do botão "Formato" do editor: proporção, resolução, quadros por segundo e qualidade da exportação.
 * Fica separado do @alx/project (que traz o validador, pesado para o navegador); o teste confere que as listas são iguais.
 */
import type { Aspect, ExportQuality, Format } from "@alx/project";

export const ASPECT_OPTIONS: { v: Aspect; label: string; sub: string }[] = [
  { v: "9:16", label: "Vertical", sub: "Shorts, Reels, TikTok" },
  { v: "16:9", label: "Horizontal", sub: "YouTube, TV" },
  { v: "1:1", label: "Quadrado", sub: "Feed" },
  { v: "4:5", label: "Retrato", sub: "Feed do Instagram" },
];

/** Resolução = lado menor do vídeo (1080p vertical é 1080×1920). */
export const RESOLUTION_OPTIONS = [720, 1080] as const;
export const FPS_OPTIONS = [24, 30, 60] as const;

export const QUALITY_OPTIONS: { v: ExportQuality; label: string; sub: string }[] = [
  { v: "rapida", label: "Rápida", sub: "Arquivo menor, exporta mais depressa" },
  { v: "equilibrada", label: "Equilibrada", sub: "Boa para quase tudo" },
  { v: "alta", label: "Alta", sub: "Mais nítida, demora mais e o arquivo é maior" },
];

const RATIO: Record<Aspect, [number, number]> = { "9:16": [9, 16], "16:9": [16, 9], "1:1": [1, 1], "4:5": [4, 5] };
const even = (n: number) => Math.round(n / 2) * 2;

export function dimensionsFor(aspect: Aspect, shortSide: number): { width: number; height: number } {
  const [w, h] = RATIO[aspect];
  const k = shortSide / Math.min(w, h);
  return { width: even(w * k), height: even(h * k) };
}

export function formatFrom(aspect: Aspect, shortSide: number, fps: Format["fps"]): Format {
  return { aspect, ...dimensionsFor(aspect, shortSide), fps };
}

export function currentChoice(f: Format): { aspect: Aspect; shortSide: number; fps: Format["fps"] } {
  return { aspect: f.aspect, shortSide: Math.min(f.width, f.height), fps: f.fps };
}

export const sameFormat = (a: Format, b: Format): boolean => a.aspect === b.aspect && a.width === b.width && a.height === b.height && a.fps === b.fps;

export const formatSummary = (f: Format): string => `${f.aspect} · ${Math.min(f.width, f.height)}p · ${f.fps} fps`;

export const QUALITY_KEY = "alx-export-quality";
type Store = Pick<Storage, "getItem" | "setItem">;

export function readQuality(store: Store = localStorage): ExportQuality {
  try {
    const v = store.getItem(QUALITY_KEY);
    return QUALITY_OPTIONS.some((o) => o.v === v) ? (v as ExportQuality) : "equilibrada";
  } catch {
    return "equilibrada";
  }
}

export function writeQuality(q: ExportQuality, store: Store = localStorage): void {
  try {
    store.setItem(QUALITY_KEY, q);
  } catch {
    /* sem armazenamento: vale só para esta abertura */
  }
}
