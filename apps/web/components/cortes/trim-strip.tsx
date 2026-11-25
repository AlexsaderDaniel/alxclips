"use client";

import { useEffect, useRef, useState } from "react";
import { chatStats, fmtNum } from "./chat-chart";

const CH = 76; // altura do gráfico em px

/** Aperta/estende o corte em até 5 s para cada lado. `s` e `e` são segundos relativos ao corte original (início 0, fim `dur`). */
export type TrimStripProps = {
  /** Mensagens por segundo, de −5 s até `dur` + 5 s (tamanho = dur + 10). */
  series: number[];
  dur: number;
  s: number;
  e: number;
  /** Posição do player em segundos relativos ao corte original. */
  t: number;
  minS: number;
  maxE: number;
  onChange: (s: number, e: number) => void;
  onCommit: (s: number, e: number) => void;
  onReset: () => void;
  /** Clique ou arraste no gráfico (fora das alças): pula o player para esse ponto (segundos relativos ao corte original). */
  onSeek?: (t: number) => void;
  /** Há o que desenhar (chat ou volume)? Se não, mostra só a faixa e uma nota. */
  hasChat: boolean;
  noChatNote?: string;
  /** O que a série mede: mensagens por segundo do chat (padrão) ou volume (valores = dB + 60, para ficarem acima de zero). */
  unit?: "msgs" | "db";
};

/** Quanto o volume é somado para virar um valor positivo no gráfico (-60 dB vira 0). */
export const DB_OFFSET = 60;

const f1 = (x: number) => (x >= 0 ? "+" : "−") + Math.abs(x).toFixed(1).replace(".", ",") + " s";
const STEP = 0.5;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const snap = (v: number) => Math.round(v / STEP) * STEP;

export function TrimStrip({ series, dur, s, e, t, minS, maxE, onChange, onCommit, onReset, onSeek, hasChat, noChatNote, unit = "msgs" }: TrimStripProps) {
  const box = useRef<HTMLDivElement>(null);
  const n = dur + 10;
  const pc = (x: number) => ((x + 5) / n) * 100;
  const tt = clamp(t, s, e);

  // o gráfico é desenhado em pixels reais (sem esticar): círculo redondo, traço de espessura fixa
  const [W, setW] = useState(600);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => entry && setW(Math.max(120, Math.round(entry.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const vals = series.slice(0, n);
  const { base, peak, pk, ratio } = chatStats(vals.length ? vals : [0]);
  const max = Math.max(1, peak) * 1.12;
  const X = (k: number) => ((k + 0.5) / n) * W; // mesma escala das alças e dos rótulos
  const Y = (v: number) => CH - 6 - (v / max) * (CH - 18);
  const line = vals.length ? "M" + vals.map((v, k) => `${X(k).toFixed(1)} ${Y(v).toFixed(1)}`).join(" L") : "";

  const apply = (ns: number, ne: number, commit: boolean) => {
    const a = clamp(snap(ns), minS, ne - 1);
    const b = clamp(snap(ne), a + 1, maxE);
    onChange(a, b);
    if (commit) onCommit(a, b);
  };
  const timeAt = (clientX: number) => {
    const r = box.current!.getBoundingClientRect();
    return ((clientX - r.left) / r.width) * n - 5;
  };
  const drag = (which: "s" | "e") => (ev: React.PointerEvent<HTMLDivElement>) => {
    ev.preventDefault();
    ev.stopPropagation(); // não conta como clique de "pular para este ponto"
    const el = ev.currentTarget;
    el.focus(); // o preventDefault acima impede o foco automático, e o teclado (← →) precisa dele
    el.setPointerCapture(ev.pointerId);
    let last = { s, e };
    const move = (m: PointerEvent) => {
      const x = timeAt(m.clientX);
      last = which === "s" ? { s: clamp(snap(x), minS, last.e - 1), e: last.e } : { s: last.s, e: clamp(snap(x), last.s + 1, maxE) };
      onChange(last.s, last.e);
    };
    const up = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      onCommit(last.s, last.e);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  };
  const key = (which: "s" | "e") => (ev: React.KeyboardEvent) => {
    const d = ev.key === "ArrowLeft" ? -STEP : ev.key === "ArrowRight" ? STEP : 0;
    if (!d) return;
    ev.preventDefault();
    ev.stopPropagation();
    which === "s" ? apply(s + d, e, true) : apply(s, e + d, true);
  };

  const changed = s !== 0 || e !== dur;
  return (
    <div className="rounded-2xl border border-line bg-surface px-4 pb-3 pt-3">
      <div className="mb-2.5 flex flex-wrap items-center gap-x-4 gap-y-1" title="Arraste as alças (até 5 s para fora do corte) ou clique no gráfico para ver aquele momento.">
        <div className="font-bold">Ajustar início e fim</div>
        <div className="font-mono text-[12.5px] text-text-2">
          início <b className="font-medium text-text">{f1(s)}</b> · fim <b className="font-medium text-text">{f1(e - dur)}</b> · duração <b className="font-medium text-accent-soft">{(e - s).toFixed(1).replace(".", ",")} s</b>
        </div>
        <div className="flex-1" />
        <span className="hidden text-[12px] text-text-3 xl:inline">Arraste as alças ou clique no gráfico para ver o momento</span>
        <button onClick={onReset} disabled={!changed} className="rounded-[7px] px-2 py-[3px] text-[12.5px] text-text-2 hover:bg-surface-3 hover:text-text disabled:opacity-40 disabled:hover:bg-transparent">
          Restaurar
        </button>
      </div>
      <div
        ref={box} className="relative mx-2 touch-none cursor-pointer" style={{ height: CH }}
        onPointerDown={(ev) => {
          if (!onSeek) return;
          const el = ev.currentTarget;
          el.setPointerCapture(ev.pointerId);
          const go = (x: number) => onSeek(clamp(timeAt(x), s, e));
          go(ev.clientX);
          const move = (m: PointerEvent) => go(m.clientX);
          const up = () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); };
          el.addEventListener("pointermove", move);
          el.addEventListener("pointerup", up);
          el.addEventListener("pointercancel", up);
        }}
      >
        <svg width={W} height={CH} viewBox={`0 0 ${W} ${CH}`} className="absolute inset-0 block rounded-md bg-bg/60" role="img"
          aria-label={!hasChat ? "Faixa do corte" : unit === "db" ? `Volume por segundo: normal ${fmtNum(base - DB_OFFSET)} dB, pico de ${fmtNum(peak - DB_OFFSET)} dB.` : `Mensagens por segundo no chat: linha de base ${fmtNum(base)}, pico de ${fmtNum(peak)}.`}>
          <rect x={(pc(s) / 100) * W} y="0" width={Math.max(0, ((pc(e) - pc(s)) / 100) * W)} height={CH} fill="rgba(47,91,255,.12)" />
          {hasChat && (
            <>
              <line x1="0" x2={W} y1={Y(base)} y2={Y(base)} stroke="#8f929d" strokeWidth="1" strokeDasharray="4 4" />
              <path d={`${line} L${W} ${CH} L0 ${CH} Z`} fill="rgba(91,130,255,.2)" />
              <path d={line} fill="none" stroke="#8fa8ff" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
              <circle cx={X(pk)} cy={Y(peak)} r="5" fill="#0a0a0b" stroke="#8fa8ff" strokeWidth="2.5" />
            </>
          )}
        </svg>
        <div className="absolute bottom-0 left-0 top-0 bg-bg/55" style={{ width: `${pc(s)}%` }} />
        <div className="absolute bottom-0 right-0 top-0 bg-bg/55" style={{ width: `${100 - pc(e)}%` }} />
        <div className="absolute bottom-0 top-0 border-y-2 border-accent" style={{ left: `${pc(s)}%`, right: `${100 - pc(e)}%` }} />
        <div className="absolute -bottom-1 -top-1 w-0.5 bg-text opacity-80" style={{ left: `${pc(tt)}%` }} aria-hidden />
        <div
          role="slider" tabIndex={0} aria-label="Início do corte" aria-valuemin={minS} aria-valuemax={e - 1} aria-valuenow={s}
          aria-valuetext={f1(s) + " em relação ao início original"}
          onPointerDown={drag("s")} onKeyDown={key("s")}
          className="absolute -bottom-2 -top-2 -ml-3.5 flex w-4 cursor-ew-resize items-center justify-center rounded-l-[7px] bg-accent"
          style={{ left: `${pc(s)}%` }}
        >
          <span className="h-5 w-0.5 rounded-sm bg-white" />
        </div>
        <div
          role="slider" tabIndex={0} aria-label="Fim do corte" aria-valuemin={s + 1} aria-valuemax={maxE} aria-valuenow={e}
          aria-valuetext={f1(e - dur) + " em relação ao fim original"}
          onPointerDown={drag("e")} onKeyDown={key("e")}
          className="absolute -bottom-2 -top-2 flex w-4 cursor-ew-resize items-center justify-center rounded-r-[7px] bg-accent"
          style={{ left: `${pc(e)}%` }}
        >
          <span className="h-5 w-0.5 rounded-sm bg-white" />
        </div>
      </div>
      <div className="relative mx-2 mt-2.5 h-[18px] font-mono text-[11px] text-text-3" aria-hidden>
        <span className="absolute left-0">−5 s</span>
        <span className="absolute -translate-x-1/2" style={{ left: `${pc(0)}%` }}>início</span>
        <span className="absolute -translate-x-1/2" style={{ left: `${pc(dur)}%` }}>fim</span>
        <span className="absolute right-0">+5 s</span>
      </div>
      <div className="mt-2.5 flex flex-wrap gap-x-[18px] gap-y-1 text-[12.5px] text-text-2">
        {hasChat && unit === "db" ? (
          <>
            <span className="text-text-3">Volume por segundo:</span>
            <span className="flex items-center gap-[7px]"><span className="w-3.5 border-t-2 border-dashed border-text-3" />Volume normal <b className="text-text">{fmtNum(base - DB_OFFSET)} dB</b></span>
            <span className="flex items-center gap-[7px]"><span className="h-[9px] w-[9px] rounded-full border-[2.5px] border-accent-soft" />Pico <b className="text-text">{fmtNum(peak - DB_OFFSET)} dB</b></span>
            {peak - base >= 3 && <span><b className="text-accent-soft">+{fmtNum(peak - base)} dB</b> acima do normal</span>}
          </>
        ) : hasChat ? (
          <>
            <span className="text-text-3">Mensagens por segundo no chat:</span>
            <span className="flex items-center gap-[7px]"><span className="w-3.5 border-t-2 border-dashed border-text-3" />Linha de base <b className="text-text">{fmtNum(base)}/s</b></span>
            <span className="flex items-center gap-[7px]"><span className="h-[9px] w-[9px] rounded-full border-[2.5px] border-accent-soft" />Pico <b className="text-text">{fmtNum(peak)}/s</b></span>
            {ratio >= 1 && <span><b className="text-accent-soft">{fmtNum(ratio)}×</b> a linha de base</span>}
          </>
        ) : (
          <span className="text-text-3">{noChatNote}</span>
        )}
      </div>
    </div>
  );
}
