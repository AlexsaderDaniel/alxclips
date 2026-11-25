"use client";

import { useEffect, useRef, useState } from "react";
import type { Aspect, ExportQuality, Format } from "@alx/project";
import { cn } from "@/lib/cn";
import { ASPECT_OPTIONS, currentChoice, FPS_OPTIONS, formatFrom, formatSummary, QUALITY_OPTIONS, readQuality, RESOLUTION_OPTIONS, sameFormat, writeQuality } from "@/lib/export-format";

const Chip = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) => (
  <button type="button" role="radio" aria-checked={on} onClick={onClick}
    className={cn("rounded-lg border px-3 py-1.5 text-[13px] font-bold", on ? "border-accent bg-accent/15 text-text" : "border-line bg-surface text-text-2 hover:bg-surface-3")}>
    {children}
  </button>
);

const Label = ({ children }: { children: React.ReactNode }) => <div className="mb-1.5 mt-3.5 text-[12px] font-bold uppercase tracking-wide text-text-3">{children}</div>;

/** Botão "Formato" do editor: proporção, resolução, quadros por segundo e qualidade da exportação. */
export function FormatPanel({ format, onApply }: { format: Format; onApply: (f: Format) => Promise<void> }) {
  const [open, setOpen] = useState(false);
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
    const away = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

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

  return (
    <div ref={box} className="relative">
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex items-center gap-2 rounded-[11px] border border-line-2 bg-surface-2 px-3.5 py-[8px] text-[13.5px] font-bold text-text hover:bg-surface-3">
        <span aria-hidden className="text-accent-soft">▭</span> Formato <span className="font-mono text-[12px] font-semibold text-text-3">{formatSummary(format)}</span>
      </button>
      {open && (
        <div role="dialog" aria-label="Formato do vídeo" className="absolute right-0 top-[calc(100%+8px)] z-50 w-[400px] rounded-2xl border border-line-2 bg-surface-2 p-4 shadow-2xl">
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
            {FPS_OPTIONS.map((f) => <Chip key={f} on={fps === f} onClick={() => setFps(f)}>{f} fps</Chip>)}
          </div>

          <button type="button" onClick={apply} disabled={!changed || busy}
            className="mt-4 w-full rounded-xl bg-accent px-4 py-2.5 font-extrabold text-white hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50">
            {busy ? "Aplicando…" : changed ? `Aplicar ${formatSummary(next)}` : "Formato atual"}
          </button>
          <p className="mt-2 text-[12px] leading-snug text-text-3">
            Muda o tamanho da tela do editor e do vídeo exportado. O editor recarrega e os clipes se ajustam sozinhos; confira o enquadramento depois.
          </p>

          <div className="mt-4 border-t border-line pt-1">
            <Label>Qualidade da exportação</Label>
            <div className="flex flex-col gap-1.5" role="radiogroup" aria-label="Qualidade da exportação">
              {QUALITY_OPTIONS.map((o) => (
                <button key={o.v} type="button" role="radio" aria-checked={quality === o.v} onClick={() => { setQuality(o.v); writeQuality(o.v); }}
                  className={cn("flex items-baseline gap-2 rounded-xl border-[1.5px] px-3 py-2 text-left", quality === o.v ? "border-accent bg-accent/10" : "border-line bg-surface hover:bg-surface-3")}>
                  <span className="text-[13.5px] font-bold">{o.label}</span>
                  <span className="text-[12px] text-text-3">{o.sub}</span>
                </button>
              ))}
            </div>
            <p className="mt-2 text-[12px] text-text-3">Vale na próxima exportação. Não muda o custo em créditos.</p>
          </div>
        </div>
      )}
    </div>
  );
}
