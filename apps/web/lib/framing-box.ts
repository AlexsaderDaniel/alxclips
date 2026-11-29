/** Contas das caixas "câmera" e "ação" da janela de enquadramento (frações do quadro da live). Puro, para testar. */
import { fitAspect, framingLayout, MIN_BOX, type Crop, type Framing } from "@alx/project/framing";

type Size = { width: number; height: number };
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export const moveBox = (b: Crop, dx: number, dy: number): Crop => ({ ...b, x: clamp(b.x + dx, 0, 1 - b.w), y: clamp(b.y + dy, 0, 1 - b.h) });

/** Arrasta o canto de baixo à direita. Com `ratio` (largura/altura, em frações), a proporção fica travada. */
export function resizeBox(b: Crop, dw: number, dh: number, ratio?: number): Crop {
  if (!ratio) return { ...b, w: clamp(b.w + dw, MIN_BOX, 1 - b.x), h: clamp(b.h + dh, MIN_BOX, 1 - b.y) };
  const w = clamp(b.w + dw, Math.max(MIN_BOX, MIN_BOX * ratio), Math.min(1 - b.x, (1 - b.y) * ratio));
  return { ...b, w, h: w / ratio };
}

/** Proporção (em frações) que a caixa da ação precisa ter, conforme o espaço que sobra embaixo da câmera. */
export function actionRatio(source: Size, output: Size, camera: Crop | null): number {
  const frame = framingLayout(source, output, { camera, action: null }).action.frame;
  const px = output.width / (output.height * (frame?.h ?? 1));
  return px * (source.height / source.width);
}

/** Ajusta a caixa à proporção, mantendo o centro e o máximo do tamanho que ela tinha. */
export function lockRatio(b: Crop, ratio: number): Crop {
  const w = Math.min(Math.max(b.w, b.h * ratio), 1, ratio);
  const h = w / ratio;
  return moveBox({ x: b.x + (b.w - w) / 2, y: b.y + (b.h - h) / 2, w, h }, 0, 0);
}

/** Como as caixas aparecem ao abrir: o que estava salvo ou um ponto de partida (câmera no canto, ação no centro). */
export function startFraming(saved: Framing | null, source: Size, output: Size, hasCamera: boolean): Framing {
  const camera = hasCamera ? (saved?.camera ?? { x: 0.02, y: 0.04, w: 0.25, h: 0.25 }) : null;
  const ratio = actionRatio(source, output, camera);
  const action = saved?.action ? lockRatio(saved.action, ratio) : fitAspect({ x: 0, y: 0, w: 1, h: 1 }, ratio * (source.width / source.height), source);
  return { camera, action };
}
