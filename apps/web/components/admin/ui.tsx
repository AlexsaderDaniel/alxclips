import { cn } from "@/lib/cn";

/** Cabeçalho das telas do admin: etiqueta amarela, pergunta que a tela responde e nota sobre moedas. */
export function AdminHead({ kicker, question, note }: { kicker: string; question: string; note?: string }) {
  return (
    <div>
      <div className="mb-1.5 text-xs font-bold uppercase tracking-[.08em] text-warning">{kicker}</div>
      <h1 className="font-display text-[32px] font-extrabold tracking-[-0.025em]">{question}</h1>
      {note && <div className="mt-1.5 text-[13px] text-text-3">{note}</div>}
    </div>
  );
}

export const FX_NOTE = "Tudo em R$ · o que as APIs cobram em US$ é convertido pelo câmbio configurado (FX_USD_BRL) · “est.” marca valores estimados";

export function AdminPage({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto flex max-w-[1120px] flex-col gap-5 px-10 pt-9">{children}</div>;
}

export function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("rounded-card border border-line bg-surface px-[22px] py-5", className)}>{children}</div>;
}

export type Tone = "good" | "bad" | "warn" | "neutral";
const TONE: Record<Tone, string> = { good: "bg-success/15 text-success-text", bad: "bg-danger/15 text-danger-text", warn: "bg-warning/15 text-warning-text", neutral: "bg-white/10 text-text-2" };

export function Chip({ tone = "neutral", children }: { tone?: Tone; children: React.ReactNode }) {
  return <span className={cn("whitespace-nowrap rounded-full px-[9px] py-[3px] text-[11.5px] font-extrabold", TONE[tone])}>{children}</span>;
}

/** Número grande com rótulo, nota e variação em relação ao mês anterior. */
export function KpiCard({ label, tag, value, sub, delta, prev }: { label: string; tag?: string; value: string; sub?: string; delta?: { text: string; tone: Tone }; prev?: string }) {
  return (
    <Card>
      <div className="flex justify-between text-[13px] font-semibold text-text-2"><span>{label}</span>{tag && <span className="text-text-3">{tag}</span>}</div>
      <div className="mb-1 mt-2 font-display text-[38px] font-extrabold tracking-[-0.03em]">{value}</div>
      {sub && <div className="mb-2.5 text-[12.5px] text-text-3">{sub}</div>}
      {delta && (
        <div className="flex items-center gap-2 text-[13px]">
          <Chip tone={delta.tone}>{delta.text}</Chip>
          <span className="text-text-3">vs. mês anterior{prev ? ` (${prev})` : ""}</span>
        </div>
      )}
    </Card>
  );
}

/** Anel de progresso: parte preenchida = acumulado; trecho claro = previsão. Valores de 0 a 1. */
export function DonutProgress({ acc, forecast, color, label }: { acc: number; forecast: number; color: string; label: string }) {
  const C = 2 * Math.PI * 48;
  const dash = (v: number) => `${Math.min(1, Math.max(0, v)) * C} ${C}`;
  return (
    <div className="relative h-40 w-40" role="img" aria-label={label}>
      <svg viewBox="0 0 120 120" width="160" height="160" className="block -rotate-90">
        <circle cx="60" cy="60" r="48" fill="none" stroke="#2c2c32" strokeWidth="12" />
        <circle cx="60" cy="60" r="48" fill="none" stroke={color} strokeOpacity=".35" strokeWidth="12" strokeLinecap="round" strokeDasharray={dash(forecast)} />
        <circle cx="60" cy="60" r="48" fill="none" stroke={color} strokeWidth="12" strokeLinecap="round" strokeDasharray={dash(acc)} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className="font-display text-[30px] font-extrabold leading-none">{Math.round(acc * 100)}%</div>
        <div className="mt-[3px] text-[11.5px] text-text-3">do limite</div>
      </div>
    </div>
  );
}

/** Tabela escura padrão do admin. `numeric` alinha a coluna à direita. */
export function DataTable({ columns, children, empty }: { columns: { label: string; numeric?: boolean }[]; children: React.ReactNode; empty?: string }) {
  const hasRows = Array.isArray(children) ? children.length > 0 : !!children;
  return (
    <div className="overflow-hidden rounded-card border border-line bg-surface">
      <table className="w-full border-collapse text-left">
        <thead>
          <tr className="text-[11.5px] font-bold uppercase tracking-[.05em] text-text-3">
            {columns.map((c) => <th key={c.label} scope="col" className={cn("px-[22px] py-3 font-bold", c.numeric && "text-right")}>{c.label}</th>)}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
      {!hasRows && empty && <div className="border-t border-[#212126] px-[22px] py-8 text-center text-text-2">{empty}</div>}
    </div>
  );
}
export const Tr = ({ children, bad }: { children: React.ReactNode; bad?: boolean }) => (
  <tr className={cn("border-t border-[#212126]", bad && "bg-danger/[.06] shadow-[inset_3px_0_0_#ff6464]")}>{children}</tr>
);
export const Td = ({ children, numeric, muted, className }: { children: React.ReactNode; numeric?: boolean; muted?: boolean; className?: string }) => (
  <td className={cn("px-[22px] py-3.5 align-middle", numeric && "text-right", muted && "text-text-2", className)}>{children}</td>
);
