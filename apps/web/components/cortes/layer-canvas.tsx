"use client";

import { useEffect, useRef } from "react";
import { fitAspect, type Layer } from "@alx/project/framing";

type Size = { width: number; height: number };

/**
 * Desenha as camadas (câmera, ação) a partir de um único vídeo, como a exportação faz: assim as duas nunca dessincronizam.
 * shortcut: redesenha a cada quadro mesmo parado; se pesar, passar a redesenhar só em play/seek.
 */
export function LayerCanvas({ video, layers, output, className }: { video: React.RefObject<HTMLVideoElement | null>; layers: Layer[]; output: Size; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  // metade da resolução final basta para a prévia
  const W = Math.round(output.width / 2);
  const H = Math.round(output.height / 2);
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const v = video.current;
      const g = canvas.current?.getContext("2d");
      if (!g || !v || v.readyState < 2 || !v.videoWidth) return;
      const src = { width: v.videoWidth, height: v.videoHeight };
      g.fillStyle = "#000";
      g.fillRect(0, 0, W, H);
      for (const { crop, frame = { x: 0, y: 0, w: 1, h: 1 } } of layers) {
        const [dx, dy, dw, dh] = [frame.x * W, frame.y * H, frame.w * W, frame.h * H];
        const c = fitAspect(crop, dw / dh, src); // recorte que cobre o lugar sem distorcer
        g.drawImage(v, c.x * src.width, c.y * src.height, c.w * src.width, c.h * src.height, dx, dy, dw, dh);
      }
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [video, layers, W, H]);
  return <canvas ref={canvas} width={W} height={H} className={className} aria-hidden />;
}
