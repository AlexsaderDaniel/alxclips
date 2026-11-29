"use client";

import { useEffect, useRef, useState } from "react";
import { Mascot } from "@/components/ui/mascot";
import { Thumb } from "@/components/ui/thumb";
import { cn } from "@/lib/cn";
import { gradient, hueOf } from "@/lib/gradient";

const POINTS = 40;
const W = 400;
const H = 84;

/** Cartão do monitor ativo: quando chega um corte novo na sessão, brilha e o Alxinho comemora. */
export function LiveCard({ moments, children }: { moments: number; children: React.ReactNode }) {
  const before = useRef(moments);
  const [hit, setHit] = useState(false);
  useEffect(() => {
    const grew = moments > before.current;
    before.current = moments;
    if (!grew) return;
    setHit(true);
    const t = setTimeout(() => setHit(false), 3200);
    return () => clearTimeout(t);
  }, [moments]);
  return (
    <div data-hit={hit || undefined} className={cn("alx-card relative flex animate-alx-up flex-col gap-4 rounded-[18px] border bg-surface p-[18px]", hit ? "border-accent" : "border-line")}>
      {hit && (
        <>
          {/* o brilho fica numa camada própria: trocar a animação do cartão o faria piscar ao voltar */}
          <span aria-hidden className="alx-hit pointer-events-none absolute inset-0 rounded-[18px]" />
          <div role="status" className="alx-cheer absolute -top-3 right-[104px] rounded-full bg-accent px-3 py-1 text-[12.5px] font-extrabold text-white">Corte novo!</div>
          <Mascot pose="comemorando" className="alx-cheer pointer-events-none absolute -top-[84px] right-2 h-[100px] w-auto" />
        </>
      )}
      {children}
    </div>
  );
}

/** Gráfico "ao vivo" do chat ou do volume (alguns segundos atrás da live) e as miniaturas dos últimos cortes. */
export function LivePulse({ series, unit, thumbs, channel }: { series: number[]; unit: "msgs" | "db"; thumbs: string[]; channel: string }) {
  // volume vem em dB (negativo): soma 60 para a altura; sempre 40 pontos, para o traço deslizar de um desenho ao outro
  const values = series.map((v) => Math.max(0, unit === "db" ? v + 60 : v));
  const padded = [...Array<number>(Math.max(0, POINTS - values.length)).fill(values[0] ?? 0), ...values].slice(-POINTS);
  const max = Math.max(unit === "db" ? 60 : 4, ...padded) * 1.15;
  const y = (v: number) => H - 5 - (v / max) * (H - 26);
  const line = padded.map((v, i) => `${i ? "L" : "M"}${((i / (POINTS - 1)) * W).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  const last = series.at(-1);
  const now = last === undefined ? null : unit === "db" ? `${Math.round(last)} dB` : `${last.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} msg/s`;
  return (
    <div className="flex flex-col gap-2.5">
      <div className="relative overflow-hidden rounded-xl bg-bg">
        <span className="absolute left-2.5 top-2 text-[11.5px] font-semibold text-text-3">{unit === "db" ? "Volume agora" : "Chat agora"}</span>
        <span className="absolute right-2.5 top-2 font-mono text-[11.5px] text-accent-soft">{now}</span>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block h-[84px] w-full" role="img" aria-label={now ? `${unit === "db" ? "Volume" : "Mensagens no chat"} de @${channel}: ${now}` : `Esperando os primeiros sinais de @${channel}`}>
          {series.length > 0 && (
            <>
              <path className="alx-line" d={`${line} L${W} ${H} L0 ${H} Z`} style={{ d: `path("${line} L${W} ${H} L0 ${H} Z")` } as React.CSSProperties} fill="rgba(91,130,255,.22)" />
              <path className="alx-line" d={line} style={{ d: `path("${line}")` } as React.CSSProperties} fill="none" stroke="#8fa8ff" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
            </>
          )}
        </svg>
        {series.length === 0 ? (
          <span className="absolute inset-x-0 bottom-4 text-center text-[12px] text-text-3">Esperando os primeiros sinais…</span>
        ) : (
          <span aria-hidden className="absolute right-0 h-2 w-2 -translate-y-1/2 animate-alx-pulse rounded-full bg-success" style={{ top: `${(y(padded.at(-1)!) / H) * 100}%` }} />
        )}
      </div>
      {thumbs.length > 0 && (
        <div className="flex gap-2" aria-label="Últimos cortes">
          {thumbs.map((id) => <Thumb key={id} assetId={id} gradient={gradient(hueOf(channel), parseInt(id.slice(0, 4), 16) % 40)} className="alx-thumb h-[54px] w-[96px] flex-none rounded-[8px]" />)}
        </div>
      )}
    </div>
  );
}
