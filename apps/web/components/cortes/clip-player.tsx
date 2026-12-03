"use client";

import { useEffect, useImperativeHandle, useRef, useState } from "react";
import type { Aspect } from "@alx/project";
import type { Layer } from "@alx/project/framing";
import { mmss } from "@/lib/gradient";
import { timeDue } from "@/lib/playback";
import { LayerCanvas } from "./layer-canvas";

export type PlayerHandle = { toggle: () => void; pause: () => void; seekBy: (seconds: number) => void; seekTo: (fileSeconds: number) => void };
export type PlayerStatus = "loading" | "cutting" | "expired" | "gone" | "discarded" | "ok";

/** Prévia do corte no formato escolhido (9:16 vertical ou 16:9 horizontal). Toca só a janela [start, end] (segundos do arquivo), então ajustar início/fim não recarrega o vídeo. */
export function ClipPlayer({
  ref, url, status, start, end, scene, onTime, aspect = "9:16", layers, output,
}: {
  ref?: React.Ref<PlayerHandle>;
  aspect?: Aspect;
  /** Recortes do corte (ação e câmera) e o tamanho da saída: com eles a prévia mostra o enquadramento real. */
  layers?: Layer[];
  output?: { width: number; height: number } | null;
  url: string | null;
  status: PlayerStatus;
  start: number;
  end: number;
  scene: string;
  onTime: (fileSeconds: number) => void;
}) {
  const v = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [cur, setCur] = useState(start);
  const win = useRef({ start, end });
  win.current = { start, end };

  const toggle = () => {
    const el = v.current;
    if (!el) return;
    if (el.paused) {
      if (el.currentTime < win.current.start || el.currentTime >= win.current.end - 0.05) el.currentTime = win.current.start;
      void el.play();
    } else el.pause();
  };
  /** Pula para um ponto (segundos do arquivo), sempre dentro da janela do corte; funciona tocando ou parado. */
  const seek = (ft: number) => {
    const el = v.current;
    if (!el) return;
    const t = Math.min(win.current.end - 0.05, Math.max(win.current.start, ft));
    el.currentTime = t;
    setCur(t);
    onTime(t);
  };
  useImperativeHandle(ref, () => ({ toggle, pause: () => v.current?.pause(), seekBy: (d: number) => v.current && seek(v.current.currentTime + d), seekTo: seek }));

  // parado: mostra o primeiro quadro da janela quando ela muda
  useEffect(() => {
    const el = v.current;
    if (el && el.paused && el.readyState > 0) el.currentTime = start;
    setCur(start);
  }, [start, url]);

  // acompanha o tempo enquanto toca e para no fim da janela; a tela só é avisada a cada TIME_STEP_MS (não a cada quadro)
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = 0;
    const tick = (now: number) => {
      const el = v.current;
      if (el) {
        if (el.currentTime >= win.current.end) {
          el.pause();
          el.currentTime = win.current.start;
        }
        if (timeDue(last, now)) {
          last = now;
          setCur(el.currentTime);
          onTime(el.currentTime);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      const el = v.current; // ao parar, a tela fica no ponto exato
      if (el) {
        setCur(el.currentTime);
        onTime(el.currentTime);
      }
    };
  }, [playing, onTime]);

  const len = Math.max(0.1, end - start);
  const pos = Math.min(len, Math.max(0, cur - start));

  return (
    <div
      className={`relative overflow-hidden rounded-[18px] border border-line shadow-player ${aspect === "16:9" ? "aspect-video w-[min(100%,calc((100vh_-_460px)*1.7778))] min-w-[300px]" : "h-[min(640px,calc(100vh_-_460px))] min-h-[260px]"}`}
      style={{ background: scene, ...(aspect === "16:9" ? {} : { aspectRatio: aspect.replace(":", " / ") }) }}
    >
      {status === "ok" && url && (
        <>
          <video
            ref={v} src={url} preload="auto" playsInline aria-label="Prévia do corte"
            className={`absolute inset-0 h-full w-full object-cover ${layers?.length && output ? "opacity-0" : ""}`}
            onLoadedMetadata={(e) => { e.currentTarget.currentTime = win.current.start; }}
            onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)}
          />
          {layers && layers.length > 0 && output && <LayerCanvas video={v} layers={layers} output={output} className="pointer-events-none absolute inset-0 h-full w-full" />}
          <div className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-bg/70 px-[9px] py-[3px] text-[11.5px] font-bold">
            <span className="h-1.5 w-1.5 rounded-full bg-[#d6d8de]" />Prévia da IA
          </div>
          <button onClick={toggle} aria-label={playing ? "Pausar" : "Reproduzir"} className="absolute inset-0 flex items-center justify-center">
            {!playing && (
              <span className="flex h-[62px] w-[62px] items-center justify-center rounded-full border-[1.5px] border-white/50 bg-bg/70">
                <span className="ml-[5px] border-y-[11px] border-l-[18px] border-y-transparent border-l-white" />
              </span>
            )}
          </button>
          <div className="pointer-events-none absolute bottom-2 left-3.5 right-3.5 flex flex-col gap-1">
            {/* barra clicável e arrastável: escolhe o momento do corte sem assistir tudo */}
            <div
              role="slider" tabIndex={0} aria-label="Posição no corte" aria-valuemin={0} aria-valuemax={Math.round(len)} aria-valuenow={Math.round(pos)} aria-valuetext={`${mmss(pos)} de ${mmss(len)}`}
              className="group pointer-events-auto cursor-pointer touch-none py-2"
              onPointerDown={(e) => {
                const bar = e.currentTarget;
                bar.setPointerCapture(e.pointerId);
                const go = (x: number) => {
                  const r = bar.getBoundingClientRect();
                  seek(win.current.start + Math.min(1, Math.max(0, (x - r.left) / r.width)) * (win.current.end - win.current.start));
                };
                go(e.clientX);
                const move = (m: PointerEvent) => go(m.clientX);
                const up = () => { bar.removeEventListener("pointermove", move); bar.removeEventListener("pointerup", up); bar.removeEventListener("pointercancel", up); };
                bar.addEventListener("pointermove", move);
                bar.addEventListener("pointerup", up);
                bar.addEventListener("pointercancel", up);
              }}
              onKeyDown={(e) => {
                const d = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
                if (!d) return;
                e.preventDefault();
                e.stopPropagation();
                seek((v.current?.currentTime ?? win.current.start) + d);
              }}
            >
              <div className="relative h-1 rounded-[9px] bg-white/30 transition-[height] group-hover:h-[6px]">
                <div className="h-full rounded-[9px] bg-accent" style={{ width: `${(pos / len) * 100}%` }} />
                <span className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow" style={{ left: `${(pos / len) * 100}%` }} aria-hidden />
              </div>
            </div>
            <div className="flex justify-between font-mono text-[11.5px] [text-shadow:0_1px_2px_#000]"><span>{mmss(pos)}</span><span>{mmss(len)}</span></div>
          </div>
        </>
      )}
      {(status === "loading" || status === "cutting" || (status === "ok" && !url)) && (
        <div className="absolute inset-0 flex animate-alx-shim items-center justify-center bg-[linear-gradient(90deg,#1c1c20_0,#2c2c32_150px,#1c1c20_300px)] bg-[length:600px_100%]">
          <span className="rounded-full bg-bg/80 px-3.5 py-2 text-[13px] font-semibold">{status === "cutting" ? "Cortando esse trecho…" : "Carregando prévia…"}</span>
        </div>
      )}
      {(status === "expired" || status === "gone" || status === "discarded") && (
        <div role={status === "discarded" ? "status" : "alert"} className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-surface p-7 text-center">
          <div className={`flex h-11 w-11 items-center justify-center rounded-full text-[22px] font-black ${status === "discarded" ? "bg-white/10 text-text-2" : "bg-danger/15 text-danger-text"}`} aria-hidden>{status === "discarded" ? "×" : "!"}</div>
          <div className="font-display text-[19px] font-bold">
            {status === "expired" ? "Esse trecho já saiu do buffer" : status === "discarded" ? "Corte descartado" : "O arquivo deste corte foi apagado"}
          </div>
          <div className="text-[13px] text-text-2">
            {status === "expired"
              ? "Guardamos só os últimos 30 min da live. Dá para descartar este corte."
              : status === "discarded"
                ? "O vídeo já foi apagado para liberar espaço, então não dá mais para restaurar. Use Excluir para tirar este corte da lista."
                : "Cortes antigos são removidos para liberar espaço."}
          </div>
        </div>
      )}
    </div>
  );
}
