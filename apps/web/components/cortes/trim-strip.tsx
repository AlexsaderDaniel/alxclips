"use client";

import { useRef } from "react";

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
};

const f1 = (x: number) => (x >= 0 ? "+" : "−") + Math.abs(x).toFixed(1).replace(".", ",") + " s";
const STEP = 0.5;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const snap = (v: number) => Math.round(v / STEP) * STEP;

export function TrimStrip({ series, dur, s, e, t, minS, maxE, onChange, onCommit, onReset, onSeek }: TrimStripProps) {
  const box = useRef<HTMLDivElement>(null);
  const n = dur + 10;
  const pc = (x: number) => ((x + 5) / n) * 100;
  const max = Math.max(1, ...series) * 1.12;
  const tt = clamp(t, s, e);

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
    <div className="mt-[22px] rounded-2xl border border-line bg-surface px-[18px] pb-3.5 pt-4">
      <div className="mb-3 flex flex-wrap items-baseline gap-[18px]">
        <div className="font-bold">Ajustar início e fim</div>
        <div className="text-[12.5px] text-text-3">Arraste as alças até 5 s para fora do corte. Clique no gráfico para pular para aquele momento.</div>
        <div className="flex-1" />
        <div className="font-mono text-[12.5px] text-text-2">
          início <b className="font-medium text-text">{f1(s)}</b> · fim <b className="font-medium text-text">{f1(e - dur)}</b> · duração <b className="font-medium text-accent-soft">{(e - s).toFixed(1).replace(".", ",")} s</b>
        </div>
        <button onClick={onReset} disabled={!changed} className="rounded-[7px] px-2 py-[3px] text-[12.5px] text-text-2 hover:bg-surface-3 hover:text-text disabled:opacity-40 disabled:hover:bg-transparent">
          Restaurar
        </button>
      </div>
      <div
        ref={box} className="relative mx-2 h-[66px] touch-none cursor-pointer"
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
        <div className="absolute inset-0 flex items-end gap-[1.5px]" aria-hidden>
          {series.slice(0, n).map((v, k) => {
            const x = k - 5;
            const bg = x >= s && x < e ? "#4067ff" : x >= 0 && x < dur ? "#4a5270" : "#38383f";
            return <div key={k} className="flex-1 rounded-t-sm" style={{ height: `${Math.max(8, (v / max) * 100)}%`, background: bg }} />;
          })}
        </div>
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
        <span className="absolute -translate-x-1/2" style={{ left: `${pc(0)}%` }}>início original</span>
        <span className="absolute -translate-x-1/2" style={{ left: `${pc(dur)}%` }}>fim original</span>
        <span className="absolute right-0">+5 s</span>
      </div>
    </div>
  );
}
