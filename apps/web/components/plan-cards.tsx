import { cn } from "@/lib/cn";
import { PLAN_TABLE } from "@/lib/plan-table";

const brl = (minor: number) => (minor / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 });
const n = (v: number) => v.toLocaleString("pt-BR");

/** Os planos lado a lado (página inicial e tela Planos). `current` marca o plano de quem está logado. */
export function PlanCards({ current }: { current?: string }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      {PLAN_TABLE.map((p) => (
        <li key={p.id} className={cn("flex flex-col rounded-card border bg-surface p-4", current === p.id ? "border-accent" : "border-line", p.soon && "opacity-60")}>
          <div className="flex items-center justify-between gap-1">
            <b className="font-display text-lg">{p.name}</b>
            {current === p.id && <span className="rounded-full bg-accent px-2 py-0.5 text-[10.5px] font-extrabold text-white">Seu plano</span>}
            {p.soon && <span className="rounded-full bg-surface-3 px-2 py-0.5 text-[10.5px] font-bold text-text-2">Em breve</span>}
          </div>
          <div className="mb-3 mt-1">
            <span className="font-display text-2xl font-extrabold">R$ {brl(p.priceMinor)}</span>
            <span className="text-[12px] text-text-3"> /mês</span>
          </div>
          <ul className="space-y-1.5 text-[13px] leading-snug text-text-2">
            <li><b className="text-text">{p.channels}</b> canais, {p.recording} gravando juntos</li>
            <li><b className="text-text">{n(p.hours)} h</b> monitoradas</li>
            <li><b className="text-text">{n(p.credits)}</b> créditos</li>
            <li>{p.storageGb} GB de armazenamento</li>
            <li>1080p até {p.maxFps} fps</li>
          </ul>
        </li>
      ))}
    </ul>
  );
}
