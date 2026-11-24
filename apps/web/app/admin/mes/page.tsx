import { formatBrl, formatUsd, monthOverview } from "@alx/admin";
import { AdminHead, AdminPage, FX_NOTE, KpiCard, type Tone } from "@/components/admin/ui";
import { getPool } from "@/lib/db";
import { currentMonth } from "../month";

export const dynamic = "force-dynamic";

/** Variação em % contra o mês anterior; `upIsGood` diz se subir é bom (receita) ou ruim (custo). */
function delta(cur: number, prev: number, upIsGood: boolean): { text: string; tone: Tone } | undefined {
  if (prev === 0) return cur === 0 ? { text: "sem mudança", tone: "neutral" } : { text: "novo", tone: "neutral" };
  const pct = Math.round(((cur - prev) / Math.abs(prev)) * 100);
  if (pct === 0) return { text: "0%", tone: "neutral" };
  return { text: `${pct > 0 ? "▲" : "▼"} ${Math.abs(pct)}%`, tone: pct > 0 === upIsGood ? "good" : "bad" };
}

export default async function Mes({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const month = currentMonth((await searchParams).mes);
  const o = await monthOverview(getPool(), month);
  return (
    <AdminPage>
      <AdminHead kicker="Admin · Visão do mês" question="Estamos no azul este mês?" note={`${FX_NOTE} · ${month}`} />
      <div className="grid grid-cols-3 gap-4">
        <KpiCard label="Receita" tag="R$" value={formatBrl(o.revenueMinor)} sub="Pagamentos registrados no mês" delta={delta(o.revenueMinor, o.previous.revenueMinor, true)} prev={formatBrl(o.previous.revenueMinor)} />
        <KpiCard label="Custo" tag="US$ · est." value={formatUsd(o.costMicroUsd)} sub="Provedores + custos fixos" delta={delta(o.costMicroUsd, o.previous.costMicroUsd, false)} prev={formatUsd(o.previous.costMicroUsd)} />
        <KpiCard label="Margem" tag="R$ · est." value={formatBrl(o.marginMinor)} sub="Receita menos custo convertido" delta={o.marginMinor < 0 ? { text: "no vermelho", tone: "bad" } : { text: "no azul", tone: "good" }} />
      </div>
    </AdminPage>
  );
}
