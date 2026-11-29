"use client";

import { useMemo, useRef, useState } from "react";
import { framingLayout, type Crop, type Framing, type Layer } from "@alx/project/framing";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { actionRatio, lockRatio, moveBox, resizeBox, startFraming } from "@/lib/framing-box";
import { cn } from "@/lib/cn";
import { LayerCanvas } from "./layer-canvas";

type Size = { width: number; height: number };
type Props = {
  url: string;
  /** Momento do vídeo (segundos do arquivo) que serve de quadro para marcar. */
  at: number;
  source: Size;
  output: Size;
  saved: Framing | null;
  saving: boolean;
  onClose: () => void;
  onSave: (framing: Framing, remember: boolean) => void;
};

const STEP = 0.01;

/** Caixa arrastável sobre o quadro: mouse (arrastar, canto para redimensionar) ou teclado (setas, + e −). */
function Box({ label, color, box, ratio, stage, onChange }: { label: string; color: string; box: Crop; ratio?: number; stage: React.RefObject<HTMLDivElement | null>; onChange: (b: Crop) => void }) {
  const drag = (resize: boolean) => (e: React.PointerEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    const from = { x: e.clientX, y: e.clientY, box };
    const move = (m: PointerEvent) => {
      const r = stage.current!.getBoundingClientRect();
      const [dx, dy] = [(m.clientX - from.x) / r.width, (m.clientY - from.y) / r.height];
      onChange(resize ? resizeBox(from.box, dx, dy, ratio) : moveBox(from.box, dx, dy));
    };
    const up = () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  };
  return (
    <div
      role="group" tabIndex={0} aria-label={`Caixa ${label}: setas movem, mais e menos mudam o tamanho`}
      onPointerDown={drag(false)}
      onKeyDown={(e) => {
        const move: Record<string, [number, number]> = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] };
        const grow = e.key === "+" || e.key === "=" ? STEP * 2 : e.key === "-" ? -STEP * 2 : 0;
        const m = move[e.key];
        if (!m && !grow) return;
        e.preventDefault();
        e.stopPropagation();
        onChange(m ? moveBox(box, ...m) : resizeBox(box, grow, grow, ratio));
      }}
      className="absolute cursor-move touch-none border-2"
      style={{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%`, borderColor: color, background: `${color}22` }}
    >
      <span className="pointer-events-none absolute left-0 top-0 px-1.5 py-0.5 text-[11px] font-extrabold text-black" style={{ background: color }}>{label}</span>
      <span onPointerDown={drag(true)} className="absolute -bottom-2 -right-2 h-4 w-4 cursor-nwse-resize rounded-full border-2 border-black" style={{ background: color }} aria-hidden />
    </div>
  );
}

export function FramingDialog({ url, at, source, output, saved, saving, onClose, onSave }: Props) {
  const vertical = output.width < output.height ? output : { width: output.height, height: output.width };
  const [framing, setFraming] = useState<Framing>(() => startFraming(saved, source, vertical, Boolean(saved?.camera)));
  const [remember, setRemember] = useState(true);
  const video = useRef<HTMLVideoElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const layers = useMemo<Layer[]>(() => {
    const l = framingLayout(source, vertical, framing);
    return l.camera ? [l.action, l.camera] : [l.action];
  }, [source, vertical.width, vertical.height, framing]);
  const hasCamera = framing.camera !== null;
  const setCamera = (camera: Crop) => setFraming((f) => ({ camera, action: lockRatio(f.action!, actionRatio(source, vertical, camera)) }));

  return (
    <Modal open onClose={() => !saving && onClose()} title="Enquadrar o vertical" className="w-[min(920px,94vw)] bg-[#18181b] p-[26px]">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <div className="font-display text-[22px] font-bold">Essa live tem câmera?</div>
        <div role="radiogroup" aria-label="Essa live tem câmera?" className="flex gap-1 rounded-xl bg-bg p-1">
          {([true, false] as const).map((v) => (
            <button key={String(v)} type="button" role="radio" aria-checked={hasCamera === v} onClick={() => setFraming((f) => startFraming(f, source, vertical, v))}
              className={cn("rounded-[9px] px-4 py-1.5 text-[13px] font-bold", hasCamera === v ? "bg-accent text-white" : "text-text-2 hover:text-text")}>{v ? "Sim" : "Não"}</button>
          ))}
        </div>
      </div>
      <p className="mb-4 text-[13px] text-text-2">
        {hasCamera ? "Coloque a caixa amarela em volta da câmera e a azul no que está acontecendo. A câmera fica em cima." : "Arraste a caixa azul até o que deve aparecer no vertical."}
      </p>
      <div className="flex items-start gap-5">
        <div className="min-w-0 flex-1">
          {/* o palco tem exatamente a proporção da live: as caixas são frações dele */}
          <div ref={stage} className="relative mx-auto select-none overflow-hidden rounded-xl bg-black" style={{ aspectRatio: `${source.width} / ${source.height}`, width: `min(100%, calc(56vh * ${source.width / source.height}))` }}>
            <video ref={video} src={url} muted playsInline preload="auto" onLoadedMetadata={(e) => { e.currentTarget.currentTime = at; }} className="absolute inset-0 h-full w-full" />
            <Box label="Ação" color="#5b82ff" box={framing.action!} ratio={actionRatio(source, vertical, framing.camera)} stage={stage} onChange={(action) => setFraming((f) => ({ ...f, action }))} />
            {framing.camera && <Box label="Câmera" color="#f2c14e" box={framing.camera} stage={stage} onChange={setCamera} />}
          </div>
        </div>
        <div className="flex flex-none flex-col items-center gap-2">
          <LayerCanvas video={video} layers={layers} output={vertical} className="h-[min(360px,50vh)] w-auto rounded-xl border border-line bg-black" />
          <span className="text-[12px] text-text-3">Como vai sair</span>
        </div>
      </div>
      <label className="mt-4 flex items-center gap-2.5 text-[13.5px] text-text-2">
        <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="h-4 w-4 accent-[var(--color-accent)]" />
        Usar também nos próximos cortes deste canal
      </label>
      <div className="mt-4 flex justify-end gap-2.5">
        <Button variant="outline" className="rounded-xl px-[18px] py-[11px]" disabled={saving} onClick={onClose}>Cancelar</Button>
        <button disabled={saving} onClick={() => onSave(framing, remember)} className="rounded-xl bg-accent px-6 py-[11px] font-extrabold text-white hover:bg-accent-hover disabled:opacity-60">{saving ? "Salvando…" : "Salvar"}</button>
      </div>
    </Modal>
  );
}
