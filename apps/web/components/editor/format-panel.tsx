"use client";

import { useEffect, useRef, useState } from "react";
import type { Aspect, ExportQuality, Format } from "@alx/project";
import { useMe } from "@/components/app-shell";
import { cn } from "@/lib/cn";
import { ASPECT_OPTIONS, currentChoice, FPS_OPTIONS, formatFrom, formatSummary, QUALITY_OPTIONS, readQuality, RESOLUTION_OPTIONS, sameFormat, writeQuality } from "@/lib/export-format";

const Chip = ({ on, onClick, children, disabled }: { on: boolean; onClick: () => void; children: React.ReactNode; disabled?: boolean }) => (
  <button type="button" role="radio" aria-checked={on} onClick={onClick} disabled={disabled}
    className={cn("rounded-lg border px-3 py-1.5 text-[13px] font-bold disabled:cursor-not-allowed disabled:opacity-40", on ? "border-accent bg-accent/15 text-text" : "border-line bg-surface text-text-2 hover:bg-surface-3")}>
    {children}
  </button>
);

const Label = ({ children }: { children: React.ReactNode }) => <div className="mb-1.5 mt-3.5 text-[12px] font-bold uppercase tracking-wide text-text-3">{children}</div>;

type Spot = { left: number; top: number; width: number; height: number };

/**
 * Onde fica o botão: dentro do editor, no espaço vazio da barra de controles do player (um vão `.alx-format-slot` com o botão, criado em
 * `attachUx`, que anda junto com o layout sem atraso) ou, se o editor mudar e o vão não existir, no cabeçalho da página.
 * Aqui só se acompanha a posição do vão, para o painel abrir ao lado dele. "wait" = ainda procurando (não pisca no cabeçalho antes de achar).
 */
function useSpot(getDoc: () => Document | null): { mode: "wait" | "slot" | "header"; spot: Spot | null } {
  const [state, setState] = useState<{ mode: "wait" | "slot" | "header"; spot: Spot | null }>({ mode: "wait", spot: null });
  useEffect(() => {
    const t0 = Date.now();
    let raf = 0;
    const tick = () => {
      const doc = getDoc();
      const slot = doc?.querySelector<HTMLElement>(".alx-format-slot");
      const fr = doc?.defaultView?.frameElement as HTMLElement | null | undefined;
      const r = slot?.getBoundingClientRect();
      if (slot && fr && r && r.width > 0) {
        const f = fr.getBoundingClientRect();
        const spot = { left: Math.round(f.left + r.left), top: Math.round(f.top + r.top), width: Math.round(r.width), height: Math.round(r.height) };
        setState((s) => (s.mode === "slot" && s.spot && s.spot.left === spot.left && s.spot.top === spot.top && s.spot.width === spot.width && s.spot.height === spot.height ? s : { mode: "slot", spot }));
      } else if (Date.now() - t0 > 4000) {
        setState((s) => (s.mode === "header" ? s : { mode: "header", spot: null }));
      }
    };
    const loop = () => {
      tick();
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [getDoc]);
  return state;
}

/** Botão "Resolução" do editor: proporção, resolução, quadros por segundo e qualidade da exportação. `toggleRef` é o que o botão de dentro do editor chama. */
export function FormatPanel({ format, onApply, getDoc, toggleRef }: { format: Format; onApply: (f: Format) => Promise<void>; getDoc: () => Document | null; toggleRef: React.MutableRefObject<(() => void) | null> }) {
  const [open, setOpen] = useState(false);
  const { mode, spot } = useSpot(getDoc);
  const maxFps = useMe().me?.plan.maxFps ?? null; // o servidor também recusa a exportação acima do plano
  toggleRef.current = () => setOpen((o) => !o);
  useEffect(() => getDoc()?.querySelector(".alx-format-btn")?.setAttribute("aria-expanded", String(open)), [open, getDoc, mode]);
  const [busy, setBusy] = useState(false);
  const start = currentChoice(format);
  const [aspect, setAspect] = useState<Aspect>(start.aspect);
  const [res, setRes] = useState<number>(start.shortSide);
  const [fps, setFps] = useState<Format["fps"]>(start.fps);
  const [quality, setQuality] = useState<ExportQuality>("equilibrada");
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => setQuality(readQuality()), []);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => !box.current?.contains(e.target as Node) && !(e.target as Element).closest?.(".alx-format-btn") && setOpen(false); // o botão do editor abre e fecha sozinho
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const docs = [document, getDoc()].filter((d): d is Document => !!d); // clique e Esc valem também dentro do editor
    docs.forEach((d) => {
      d.addEventListener("mousedown", away);
      d.addEventListener("keydown", esc);
    });
    return () => docs.forEach((d) => {
      d.removeEventListener("mousedown", away);
      d.removeEventListener("keydown", esc);
    });
  }, [open, getDoc]);

  const next = formatFrom(aspect, res, fps);
  const changed = !sameFormat(next, format);

  async function apply() {
    setBusy(true);
    try {
      await onApply(next);
    } finally {
      setBusy(false);
    }
  }

  if (mode === "wait") return null;
  return (
    <div
      ref={box}
      className={cn(mode === "header" ? "relative" : "pointer-events-none fixed z-40")}
      style={mode === "slot" && spot ? { left: spot.left, top: spot.top, width: spot.width, height: spot.height } : undefined}
    >
      {mode === "header" && (
        <button onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Formato do vídeo" title={`Resolução, proporção, fps e qualidade. Agora: ${formatSummary(format)}`}
          className="flex items-center gap-2 rounded-[11px] border border-line-2 bg-surface-2 px-3.5 py-[8px] text-[13.5px] font-bold text-text hover:bg-surface-3">
          <span aria-hidden className="text-accent-soft">▭</span> Resolução
        </button>
      )}
      {open && (
        <div role="dialog" aria-label="Formato do vídeo"
          className={cn("pointer-events-auto absolute z-50 w-[400px] rounded-2xl border border-line-2 bg-surface-2 p-4 shadow-2xl",
            mode === "header" ? "right-0 top-[calc(100%+8px)]" : cn("bottom-[calc(100%+4px)] overflow-y-auto", spot && spot.left < 360 ? "left-0" : "right-0"))}
          style={mode === "slot" && spot ? { maxHeight: Math.max(240, spot.top - 16) } : undefined}>
          <div className="font-display text-[17px] font-bold">Formato do vídeo</div>

          <Label>Proporção</Label>
          <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Proporção">
            {ASPECT_OPTIONS.map((o) => (
              <button key={o.v} type="button" role="radio" aria-checked={aspect === o.v} onClick={() => setAspect(o.v)}
                className={cn("rounded-xl border-[1.5px] p-2.5 text-left", aspect === o.v ? "border-accent bg-accent/10" : "border-line bg-surface hover:bg-surface-3")}>
                <div className="flex items-baseline gap-1.5"><span className="font-mono font-bold">{o.v}</span><span className="text-[12.5px] font-semibold text-text-2">{o.label}</span></div>
                <div className="text-[11.5px] text-text-3">{o.sub}</div>
              </button>
            ))}
          </div>

          <Label>Resolução</Label>
          <div className="flex gap-1.5" role="radiogroup" aria-label="Resolução">
            {RESOLUTION_OPTIONS.map((r) => <Chip key={r} on={res === r} onClick={() => setRes(r)}>{r}p{r === 1080 ? " (recomendada)" : ""}</Chip>)}
          </div>

          <Label>Quadros por segundo</Label>
          <div className="flex gap-1.5" role="radiogroup" aria-label="Quadros por segundo">
            {FPS_OPTIONS.map((f) => <Chip key={f} on={fps === f} onClick={() => setFps(f)} disabled={maxFps !== null && f > maxFps}>{f} fps</Chip>)}
          </div>
          {maxFps !== null && maxFps < 60 && <p className="mt-1.5 text-[12px] text-text-3">Seu plano exporta em até {maxFps} fps.</p>}

          <button type="button" onClick={apply} disabled={!changed || busy}
            className="mt-4 w-full rounded-xl bg-accent px-4 py-2.5 font-extrabold text-white hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50">
            {busy ? "Aplicando…" : changed ? `Aplicar ${formatSummary(next)} (recarrega o editor)` : "Formato atual"}
          </button>
          <div className="mt-3 border-t border-line pt-0.5">
            <Label>Qualidade da exportação</Label>
            <div className="flex gap-1.5" role="radiogroup" aria-label="Qualidade da exportação">
              {QUALITY_OPTIONS.map((o) => <Chip key={o.v} on={quality === o.v} onClick={() => { setQuality(o.v); writeQuality(o.v); }}>{o.label}</Chip>)}
            </div>
            <p className="mt-2 text-[12px] text-text-3">{QUALITY_OPTIONS.find((o) => o.v === quality)?.sub}. Vale na próxima exportação; a qualidade não muda o custo em créditos.</p>
          </div>
        </div>
      )}
    </div>
  );
}
