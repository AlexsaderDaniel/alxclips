"use client";

import { useEffect, useId, useRef, useState } from "react";

export const sensitivityWord = (v: number) => (v < 0.34 ? "Baixa" : v < 0.67 ? "Média" : "Alta");

/**
 * Sensibilidade de um monitor (0 a 100%). Mexer no controle salva sozinho depois de uma pausa curta
 * (`onCommit`), então não precisa de botão. Com `onCommit` ausente, só muda o valor local (formulário de novo monitor).
 */
export function SensitivitySlider({ value, onChange, onCommit, disabled }: { value: number; onChange?: (v: number) => void; onCommit?: (v: number) => void; disabled?: boolean }) {
  const id = useId();
  const [local, setLocal] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const dirty = useRef(false);
  // valor novo vindo do servidor só vale quando a pessoa não está no meio de uma mudança
  useEffect(() => {
    if (!dirty.current) setLocal(value);
  }, [value]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const pct = Math.round(local * 100);
  return (
    <div className="w-full">
      <div className="mb-1 flex items-baseline justify-between text-[12.5px]">
        <label htmlFor={id} className="font-semibold text-text-2">Sensibilidade</label>
        <span className="text-text-2"><b className="font-medium text-text">{pct}%</b> · {sensitivityWord(local)}</span>
      </div>
      <input
        id={id} type="range" min={0} max={100} step={5} value={pct} disabled={disabled}
        aria-valuetext={`${pct}% (${sensitivityWord(local)})`}
        onChange={(e) => {
          const v = Number(e.target.value) / 100;
          dirty.current = true;
          setLocal(v);
          onChange?.(v);
          clearTimeout(timer.current);
          if (onCommit) {
            timer.current = setTimeout(() => {
              dirty.current = false;
              onCommit(v);
            }, 450);
          } else dirty.current = false;
        }}
        style={{ "--fill": `${pct}%` } as React.CSSProperties}
        className="alx-range my-1.5 block w-full"
      />
      <div className="flex justify-between text-[11px] text-text-3"><span>Menos cortes, mais certeiros</span><span>Mais cortes</span></div>
    </div>
  );
}
