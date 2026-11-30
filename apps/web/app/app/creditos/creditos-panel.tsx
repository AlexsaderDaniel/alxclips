"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";

type Entry = { id: number; at: number; delta: number; reason: string; ref: string | null; note: string | null; balance: number };
type Ledger = {
  balance: number;
  plan: { name: string; kind: "legacy" | "trial" | "paid"; includedHours: number; storageGb: number };
  usedHours: number;
  storageUsedGb: number;
  entries: Entry[];
};

const TITLE: Record<string, string> = {
  admin_grant: "Ajuste do administrador", purchase: "Compra de créditos", plan_grant: "Créditos do plano", monitor_overage: "Monitoramento excedente",
  plan_expire: "Créditos do plano que venceram", render: "Exportação", tts: "Voz IA", stt: "Legendas", ai_video: "Vídeo de IA", refund: "Estorno", adjustment: "Ajuste",
};
const pt = (n: number) => n.toLocaleString("pt-BR");
const PERIOD = {
  legacy: { total: "por mês", now: "neste mês" },
  trial: { total: "no teste", now: "no teste" },
  paid: { total: "por ciclo", now: "neste ciclo" },
};
const when = (ts: number) => new Date(ts).toLocaleString("pt-BR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).replace(".", "").replace(",", " ·");

function Bar({ label, used, total, unit, color }: { label: string; used: number; total: number; unit: string; color: string }) {
  const pct = total > 0 ? Math.min(100, (used / total) * 100) : 0;
  return (
    <div>
      <div className="mb-2 flex justify-between"><span>{label}</span><span><b>{pt(used)}</b> de {pt(total)} {unit}</span></div>
      <div className="h-2 overflow-hidden rounded-[9px] bg-line" role="progressbar" aria-label={label} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full" style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
  );
}

export function CreditosPanel() {
  const [l, setL] = useState<Ledger | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    fetch("/api/credits")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setL)
      .catch(() => setFailed(true));
  }, []);

  if (failed) return <p role="alert" className="mx-auto max-w-[1040px] px-10 pt-10 text-danger-text">Não consegui carregar seus créditos. Atualize a página.</p>;
  if (!l) return <div className="mx-auto h-[300px] max-w-[1040px] animate-alx-shim px-10 pt-10" aria-busy />;

  return (
    // a página ocupa a tela e não rola: com muitos lançamentos, só o extrato rola dentro da caixa
    <div className="mx-auto flex h-[calc(100vh-80px)] min-h-[480px] max-w-[1040px] flex-col gap-4 px-10 pt-6">
      <div className="grid flex-none grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] gap-4">
        <div className="rounded-panel border border-[#2a3050] bg-[linear-gradient(135deg,#14204a,#141416_70%)] px-6 py-5">
          <div className="text-[13px] font-semibold text-text-2">Saldo atual</div>
          <div className="my-1 mb-3 flex items-baseline gap-3">
            <span className="font-display text-[56px] font-extrabold leading-none tracking-[-0.04em]">{pt(l.balance)}</span>
            <span className="text-xl text-text-2">créditos</span>
          </div>
          <div className="flex items-center gap-3.5 rounded-xl border border-accent/35 bg-accent/10 px-3.5 py-3 text-[13.5px] text-[#b8c8ff]">
            <span className="flex-1">Seu plano {l.plan.name} inclui {pt(l.plan.includedHours)} h monitoradas {PERIOD[l.plan.kind].total}. Precisa de mais?</span>
            <Link href="/app/planos" className="rounded-[9px] bg-accent px-3 py-[7px] text-[13px] font-extrabold text-white hover:bg-accent-hover hover:text-white">Ver planos</Link>
          </div>
        </div>
        <div className="flex flex-col gap-3.5 rounded-panel border border-line bg-surface px-6 py-5">
          <div className="flex items-baseline justify-between">
            <div className="text-base font-bold">Uso do plano {l.plan.name}</div>
            <div className="text-[12.5px] text-text-3">{PERIOD[l.plan.kind].now}</div>
          </div>
          <Bar label="Horas monitoradas" used={l.usedHours} total={l.plan.includedHours} unit="h" color="#2f5bff" />
          <Bar label="Armazenamento" used={l.storageUsedGb} total={l.plan.storageGb} unit="GB" color="#d6d8de" />
          {l.plan.kind !== "legacy" && <div className="text-[12.5px] text-text-3">Acabaram as horas ou o armazenamento, o monitor para. Nada acumula de um ciclo para o outro.</div>}
        </div>
      </div>

      <div className="flex min-h-0 flex-col overflow-hidden rounded-panel border border-line bg-surface">
        <div className="flex-none border-b border-line px-6 py-3 text-base font-bold">Extrato</div>
        {l.entries.length === 0 ? (
          <div className="px-6 py-10 text-center text-text-2">Nenhum lançamento ainda. Créditos usados e recebidos aparecem aqui.</div>
        ) : (
          <div className="min-h-0 overflow-auto" tabIndex={0} aria-label="Lançamentos do extrato">
          <table className="w-full border-collapse">
            <thead className="sticky top-0 bg-surface">
              <tr className="text-left text-xs font-semibold uppercase tracking-[.04em] text-text-3">
                <th className="w-[170px] px-6 py-2.5 font-semibold">Data</th><th className="py-2.5 font-semibold">Lançamento</th>
                <th className="w-[90px] py-2.5 text-right font-semibold">Valor</th><th className="w-[114px] py-2.5 pr-6 text-right font-semibold">Saldo</th>
              </tr>
            </thead>
            <tbody>
              {l.entries.map((e) => (
                <tr key={e.id} className="border-t border-[#212126]">
                  <td className="px-6 py-[13px] text-[13px] text-text-2">{when(e.at)}</td>
                  <td className="py-[13px]">
                    <div className="font-semibold">{TITLE[e.reason] ?? e.reason}</div>
                    {(e.ref || e.note) && <div className="break-words pr-4 text-[12.5px] text-text-3">{e.ref ?? e.note}</div>}
                  </td>
                  <td className={cn("py-[13px] text-right font-bold", e.delta > 0 ? "text-success-text" : "text-text")}>{e.delta > 0 ? "+" : "−"}{Math.abs(e.delta)}</td>
                  <td className="py-[13px] pr-6 text-right text-text-2">{pt(e.balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
      </div>
    </div>
  );
}
