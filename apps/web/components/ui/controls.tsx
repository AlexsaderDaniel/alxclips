"use client";

import { cn } from "@/lib/cn";

/** Liga/desliga acessível (role="switch"). */
export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      role="switch" aria-checked={checked} aria-label={label} disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn("relative h-[26px] w-11 flex-none rounded-full transition-colors disabled:cursor-not-allowed", checked ? "bg-accent" : "bg-line-2")}
    >
      <span className={cn("absolute top-[3px] h-5 w-5 rounded-full transition-[left]", checked ? "left-[21px] bg-white" : "left-[3px] bg-text-2")} />
    </button>
  );
}

/** Linha com − valor +, usada no Perfil de corte. */
export function Stepper({ label, hint, value, unit, min, max, step, onChange }: {
  label: string; hint: string; value: number; unit: string; min: number; max: number; step: number; onChange: (v: number) => void;
}) {
  const btn = "flex h-[30px] w-[30px] items-center justify-center rounded-[9px] bg-surface-3 text-lg font-bold hover:bg-surface-4 disabled:opacity-40 disabled:hover:bg-surface-3";
  return (
    <div className="flex items-center gap-2.5 rounded-xl bg-surface-2 px-3.5 py-3">
      <div className="flex-1">
        <div className="text-[13.5px] font-semibold">{label}</div>
        <div className="text-xs text-text-3">{hint}</div>
      </div>
      <button className={btn} aria-label={`Diminuir ${label}`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))}>−</button>
      <div className="min-w-[54px] text-center font-mono text-[15px] font-medium" aria-live="polite">{value} {unit}</div>
      <button className={btn} aria-label={`Aumentar ${label}`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))}>+</button>
    </div>
  );
}

/** Escolha entre poucas opções lado a lado. */
export function Segmented<T extends string>({ value, options, onChange, label, mono, neutral }: {
  value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string; mono?: boolean; neutral?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-1 rounded-xl bg-surface-2 p-1">
      {options.map((o) => (
        <button
          key={o.value} role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}
          className={cn("rounded-[9px] px-[18px] py-2 font-bold", mono && "font-mono", value === o.value ? (neutral ? "bg-surface-4 text-text" : "bg-accent text-white") : cn(neutral ? "text-text-3" : "text-text-2", "hover:text-text"))}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Painel padrão (cartão escuro de 18 px). */
export function Panel({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("rounded-card border border-line bg-surface px-[22px] py-5", className)}>{children}</div>;
}
