"use client";

import { useEffect, useImperativeHandle, useRef, useState } from "react";
import { mmss } from "@/lib/gradient";

export type PlayerHandle = { toggle: () => void };
export type PlayerStatus = "loading" | "cutting" | "expired" | "gone" | "ok";

/** Prévia do corte no formato escolhido (9:16 vertical ou 16:9 horizontal). Toca só a janela [start, end] (segundos do arquivo), então ajustar início/fim não recarrega o vídeo. */
export function ClipPlayer({
  ref, url, status, start, end, scene, onTime, aspect = "9:16",
}: {
  ref?: React.Ref<PlayerHandle>;
  aspect?: "9:16" | "16:9";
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
  useImperativeHandle(ref, () => ({ toggle }), []);

  // parado: mostra o primeiro quadro da janela quando ela muda
  useEffect(() => {
    const el = v.current;
    if (el && el.paused && el.readyState > 0) el.currentTime = start;
    setCur(start);
  }, [start, url]);

  // acompanha o tempo quadro a quadro enquanto toca e para no fim da janela
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const tick = () => {
      const el = v.current;
      if (el) {
        if (el.currentTime >= win.current.end) {
          el.pause();
          el.currentTime = win.current.start;
        }
        setCur(el.currentTime);
        onTime(el.currentTime);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, onTime]);

  const len = Math.max(0.1, end - start);
  const pos = Math.min(len, Math.max(0, cur - start));

  return (
    <div
      className={`relative overflow-hidden rounded-[18px] border border-line shadow-player ${aspect === "9:16" ? "h-[476px] w-[268px]" : "aspect-video w-full max-w-[560px]"}`}
      style={{ background: scene }}
    >
      {status === "ok" && url && (
        <>
          <video
            ref={v} src={url} preload="auto" playsInline aria-label="Prévia do corte"
            className="absolute inset-0 h-full w-full object-cover"
            onLoadedMetadata={(e) => { e.currentTarget.currentTime = win.current.start; }}
            onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)}
          />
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
          <div className="pointer-events-none absolute bottom-4 left-3.5 right-3.5 flex flex-col gap-2">
            <div className="h-1 overflow-hidden rounded-[9px] bg-white/30"><div className="h-full bg-accent" style={{ width: `${(pos / len) * 100}%` }} /></div>
            <div className="flex justify-between font-mono text-[11.5px] [text-shadow:0_1px_2px_#000]"><span>{mmss(pos)}</span><span>{mmss(len)}</span></div>
          </div>
        </>
      )}
      {(status === "loading" || status === "cutting" || (status === "ok" && !url)) && (
        <div className="absolute inset-0 flex animate-alx-shim items-center justify-center bg-[linear-gradient(90deg,#1c1c20_0,#2c2c32_150px,#1c1c20_300px)] bg-[length:600px_100%]">
          <span className="rounded-full bg-bg/80 px-3.5 py-2 text-[13px] font-semibold">{status === "cutting" ? "Cortando esse trecho…" : "Carregando prévia…"}</span>
        </div>
      )}
      {(status === "expired" || status === "gone") && (
        <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-surface p-7 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-danger/15 text-[22px] font-black text-danger-text" aria-hidden>!</div>
          <div className="font-display text-[19px] font-bold">{status === "expired" ? "Esse trecho já saiu do buffer" : "O arquivo deste corte foi apagado"}</div>
          <div className="text-[13px] text-text-2">
            {status === "expired" ? "Guardamos só os últimos 30 min da live. Dá para descartar este corte." : "Cortes descartados ou antigos são removidos para liberar espaço."}
          </div>
        </div>
      )}
    </div>
  );
}
