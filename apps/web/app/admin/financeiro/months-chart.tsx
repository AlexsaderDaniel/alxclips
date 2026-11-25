"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { niceMax, ticksFor } from "./chart-scale";

export type MonthPoint = { month: string; short: string; full: string; revenueBrl: number; costBrl: number; marginBrl: number };

// séries validadas (azul e laranja do conjunto padrão, no escuro): distinguíveis para daltonismo e com contraste na superfície do cartão
const REVENUE = "#3987e5";
const COST = "#d95926";

const W = 760;
const H = 270;
const M = { l: 62, r: 12, t: 14, b: 34 };
const PLOT_W = W - M.l - M.r;
const PLOT_H = H - M.t - M.b;
const BAR_W = 26;
const GAP = 4;

const brl = (n: number) => `R$ ${n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const brlShort = (n: number) => (n === 0 ? "R$ 0" : `R$ ${n.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}`);

/** Barra com o topo arredondado (4 px) e a base reta, ancorada na linha de base. */
function barPath(x: number, y: number, w: number, h: number, r = 4): string {
  if (h <= 0) return "";
  const rr = Math.min(r, h, w / 2);
  return `M${x},${y + h} V${y + rr} Q${x},${y} ${x + rr},${y} H${x + w - rr} Q${x + w},${y} ${x + w},${y + rr} V${y + h} Z`;
}

/** Receita e custo de cada mês, lado a lado (em R$). Passar o mouse mostra os valores e a margem; clicar abre o mês. `months` em ordem cronológica. */
export function MonthsChart({ months, current }: { months: MonthPoint[]; current: string }) {
  const router = useRouter();
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(0, ...months.flatMap((m) => [m.revenueBrl, m.costBrl])));
  const empty = months.every((m) => m.revenueBrl === 0 && m.costBrl === 0);
  const y = (v: number) => M.t + PLOT_H - (v / max) * PLOT_H;
  const groupW = PLOT_W / months.length;
  const h = hover === null ? null : months[hover]!;

  return (
    <div>
      <div className="mb-2 flex items-center gap-5 text-[13px] text-text-2" aria-hidden>
        <span className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-[3px]" style={{ background: REVENUE }} />Receita</span>
        <span className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-[3px]" style={{ background: COST }} />Custo</span>
      </div>
      <div className="relative rounded-card border border-line bg-surface px-3 pb-2 pt-3">
        <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={`Receita e custo dos últimos ${months.length} meses. ${months.map((m) => `${m.full}: receita ${brl(m.revenueBrl)}, custo ${brl(m.costBrl)}, margem ${brl(m.marginBrl)}`).join("; ")}.`}>
          {ticksFor(max).map((t) => (
            <g key={t}>
              <line x1={M.l} x2={W - M.r} y1={y(t)} y2={y(t)} stroke="#2c2c32" strokeWidth={1} strokeDasharray={t === 0 ? undefined : "3 4"} />
              <text x={M.l - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#8f929d">{brlShort(t)}</text>
            </g>
          ))}
          {months.map((m, i) => {
            const cx = M.l + groupW * i + groupW / 2;
            const x1 = cx - BAR_W - GAP / 2;
            const x2 = cx + GAP / 2;
            const sel = m.month === current;
            return (
              <g key={m.month}>
                {(sel || hover === i) && <rect x={M.l + groupW * i + 4} y={M.t} width={groupW - 8} height={PLOT_H} rx={8} fill="#ffffff" opacity={hover === i ? 0.06 : 0.03} />}
                <path d={barPath(x1, y(m.revenueBrl), BAR_W, y(0) - y(m.revenueBrl))} fill={REVENUE} />
                <path d={barPath(x2, y(m.costBrl), BAR_W, y(0) - y(m.costBrl))} fill={COST} />
                <text x={cx} y={H - 12} textAnchor="middle" fontSize="12" fontWeight={sel ? 700 : 500} fill={sel ? "#f5f6f8" : "#8f929d"}>{m.short}</text>
                <rect
                  x={M.l + groupW * i} y={M.t} width={groupW} height={PLOT_H + M.b} fill="transparent" style={{ cursor: "pointer" }}
                  onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onClick={() => router.push(`/admin/financeiro?mes=${m.month}`)}
                />
              </g>
            );
          })}
          {empty && <text x={M.l + PLOT_W / 2} y={M.t + PLOT_H / 2} textAnchor="middle" fontSize="13" fill="#8f929d">Sem receita nem custo nestes meses</text>}
        </svg>
        {h && hover !== null && (
          <div
            className="pointer-events-none absolute top-3 z-10 w-[190px] rounded-xl border border-line-2 bg-surface-2 px-3 py-2.5 text-[12.5px] shadow-popover"
            style={{ left: `clamp(8px, calc(${((M.l + groupW * hover + groupW / 2) / W) * 100}% - 95px), calc(100% - 198px))` }}
          >
            <div className="mb-1.5 font-bold first-letter:uppercase">{h.full}</div>
            <div className="flex items-center justify-between"><span className="flex items-center gap-1.5 text-text-2"><i className="h-2 w-2 rounded-sm" style={{ background: REVENUE }} />Receita</span><b>{brl(h.revenueBrl)}</b></div>
            <div className="flex items-center justify-between"><span className="flex items-center gap-1.5 text-text-2"><i className="h-2 w-2 rounded-sm" style={{ background: COST }} />Custo</span><b>{brl(h.costBrl)}</b></div>
            <div className="mt-1.5 flex items-center justify-between border-t border-line pt-1.5"><span className="text-text-2">Margem</span><b className={h.marginBrl < 0 ? "text-danger-text" : "text-success-text"}>{h.marginBrl < 0 ? "−" : "+"} {brl(Math.abs(h.marginBrl))}</b></div>
          </div>
        )}
      </div>
    </div>
  );
}
