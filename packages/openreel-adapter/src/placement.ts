/**
 * Lugar de uma camada na tela (`frame`, frações) ↔ transformação do OpenReel (escala e deslocamento em pixels do projeto,
 * a partir do centro). O editor desenha o recorte ajustado dentro da tela inteira e depois escala e desloca.
 */
import type { Crop } from "@alx/project";
import type { OrTransform } from "./types";

export type Size = { width: number; height: number };

/** Tamanho em que o OpenReel desenha o recorte antes da escala (mesma conta de `resolveCanvasFitDimensions`). */
function drawnSize(fit: OrTransform["fitMode"], crop: Crop, src: Size, out: Size): Size {
  if (fit === "stretch") return out;
  const aspect = (crop.w * src.width) / (crop.h * src.height);
  const wider = aspect > out.width / out.height;
  return (fit === "cover" ? wider : !wider) ? { width: out.height * aspect, height: out.height } : { width: out.width, height: out.width / aspect };
}

export function toPlacement(frame: Crop, crop: Crop, src: Size, out: Size): Pick<OrTransform, "fitMode" | "scale" | "position"> {
  const d = drawnSize("contain", crop, src, out);
  return {
    fitMode: "contain",
    scale: { x: (frame.w * out.width) / d.width, y: (frame.h * out.height) / d.height },
    position: { x: (frame.x + frame.w / 2 - 0.5) * out.width, y: (frame.y + frame.h / 2 - 0.5) * out.height },
  };
}

const r6 = (v: number) => Math.round(v * 1e6) / 1e6;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function fromPlacement(t: OrTransform, crop: Crop, src: Size, out: Size): Crop {
  const d = drawnSize(t.fitMode, crop, src, out);
  const w = (d.width * Math.abs(t.scale.x)) / out.width;
  const h = (d.height * Math.abs(t.scale.y)) / out.height;
  return {
    x: r6(clamp(0.5 + t.position.x / out.width - w / 2, -4, 4)),
    y: r6(clamp(0.5 + t.position.y / out.height - h / 2, -4, 4)),
    w: r6(clamp(w, 0.001, 8)),
    h: r6(clamp(h, 0.001, 8)),
  };
}
