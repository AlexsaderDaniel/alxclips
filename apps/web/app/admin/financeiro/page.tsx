import Link from "next/link";
import { fixedCostsOfMonth, formatBrl, formatUsd, limitsAndPauses, monthOverview, payablesByProvider } from "@alx/admin";
import { AdminHead, AdminPage, Card, Chip, DataTable, FX_NOTE, KpiCard, Td, Tr, type Tone } from "@/components/admin/ui";
import { getPool } from "@/lib/db";
import { currentMonth, lastMonths, monthLabel, shiftMonth } from "../month";
import { FixedCosts } from "./fixed-costs";

export const dynamic = "force-dynamic";

/** Variação em % contra o mês anterior; `upIsGood` diz se subir é bom (receita) ou ruim (custo). */
function delta(cur: number, prev: number, upIsGood: boolean): { text: string; tone: Tone } | undefined {
  if (prev === 0) return cur === 0 ? { text: "sem mudança", tone: "neutral" } : { text: "novo", tone: "neutral" };
  const pct = Math.round(((cur - prev) / Math.abs(prev)) * 100);
  if (pct === 0) return { text: "0%", tone: "neutral" };
  return { text: `${pct > 0 ? "▲" : "▼"} ${Math.abs(pct)}%`, tone: pct > 0 === upIsGood ? "good" : "bad" };
}

const arrow = "flex h-9 w-9 items-center justify-center rounded-[10px] border border-line-2 text-lg font-bold text-text-2 hover:bg-surface-3 hover:text-text";

export default async function Financeiro({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const month = currentMonth((await searchParams).mes);
  const isCurrent = month === currentMonth();
  const pool = getPool();
  const history = lastMonths(month, 6);
  const [o, providers, fixed, { limits }, past] = await Promise.all([
    monthOverview(pool, month),
    payablesByProvider(pool, month, new Date()),
    fixedCostsOfMonth(pool, month),
    limitsAndPauses(pool),
    Promise.all(history.map((m) => monthOverview(pool, m))),
  ]);
  // limite mensal por provedor, quando existir
  const limitOf = (provider: string) => limits.find((l) => l.scope === "provider" && l.provider === provider && l.period === "month")?.limitMicroUsd;
  const fixedOf = (provider: string) => fixed.filter((f) => f.provider === provider).reduce((s, f) => s + f.amountMicroUsd, 0);
  // o que é medido (chamadas dos provedores); a previsão do provedor já traz o custo fixo dele, que aparece na lista de baixo
  const measured = providers
    .map((r) => ({ provider: r.provider, spent: r.spentMicroUsd, forecast: r.forecastMicroUsd - fixedOf(r.provider) }))
    .filter((r) => r.spent > 0 || r.forecast > 0);
  const fixedTotal = fixed.reduce((s, f) => s + f.amountMicroUsd, 0);
  const forecastTotal = measured.reduce((s, r) => s + r.forecast, 0) + fixedTotal;

  return (
    <AdminPage>
      <div className="flex items-end justify-between gap-4">
        <AdminHead kicker="Admin · Financeiro" question={isCurrent ? "Estamos no azul este mês?" : `Como foi ${monthLabel(month)}?`} note={FX_NOTE} />
        <nav aria-label="Mês" className="flex flex-none items-center gap-2">
          <Link href={`/admin/financeiro?mes=${shiftMonth(month, -1)}`} aria-label="Mês anterior" className={arrow}>‹</Link>
          <span className="min-w-[150px] text-center font-display text-[15px] font-bold first-letter:uppercase">{monthLabel(month)}</span>
          {isCurrent ? <span className={`${arrow} cursor-not-allowed opacity-40`} aria-hidden>›</span> : <Link href={`/admin/financeiro?mes=${shiftMonth(month, 1)}`} aria-label="Próximo mês" className={arrow}>›</Link>}
        </nav>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <KpiCard label="Receita" tag="R$" value={formatBrl(o.revenueMinor)} sub="Pagamentos registrados no mês" delta={delta(o.revenueMinor, o.previous.revenueMinor, true)} prev={formatBrl(o.previous.revenueMinor)} />
        <KpiCard label="Custo" tag="US$ · est." value={formatUsd(o.costMicroUsd)} sub="Provedores + custos fixos" delta={delta(o.costMicroUsd, o.previous.costMicroUsd, false)} prev={formatUsd(o.previous.costMicroUsd)} />
        <KpiCard label="Margem" tag="R$ · est." value={formatBrl(o.marginMinor)} sub="Receita menos custo convertido" delta={o.marginMinor < 0 ? { text: "no vermelho", tone: "bad" } : { text: "no azul", tone: "good" }} />
      </div>

      <Card>
        <div className="mb-4 flex items-baseline justify-between gap-4">
          <h2 className="font-display text-[19px] font-bold">Para onde vai o dinheiro</h2>
          <div className="text-[13px] text-text-2">Previsto para o mês <b className="ml-1 font-display text-[22px] text-text">{formatUsd(forecastTotal)}</b></div>
        </div>

        <div className="mb-2 text-[13px] font-semibold text-text-2">Medido sozinho <span className="font-normal text-text-3">· chamadas aos provedores, não dá para editar</span></div>
        <DataTable columns={[{ label: "Nome" }, { label: "Gasto até agora", numeric: true }, { label: "Previsão (est.)", numeric: true }, { label: "Limite do mês", numeric: true }]} empty="Nenhum custo medido neste mês.">
          {measured.map((r) => {
            const limit = limitOf(r.provider);
            const tone: Tone = !limit ? "neutral" : r.spent >= limit ? "bad" : r.forecast >= limit ? "warn" : "good";
            return (
              <Tr key={r.provider} bad={tone === "bad"}>
                <Td><b>{r.provider}</b></Td>
                <Td numeric>{formatUsd(r.spent)}</Td>
                <Td numeric muted>{formatUsd(r.forecast)}</Td>
                <Td numeric>{limit ? <span className="inline-flex items-center gap-2">{formatUsd(limit)}<Chip tone={tone}>{tone === "bad" ? "Acima" : tone === "warn" ? "Vai passar" : "Ok"}</Chip></span> : <span className="text-text-3">sem limite</span>}</Td>
              </Tr>
            );
          })}
        </DataTable>

        <div className="mb-1 mt-6 flex items-baseline justify-between text-[13px] font-semibold text-text-2">
          <span>Custos fixos <span className="font-normal text-text-3">· você edita (mensalidades, domínio...)</span></span>
          <span className="text-text-3">{formatUsd(fixedTotal)}</span>
        </div>
        <FixedCosts month={month} rows={fixed.map((f) => ({ id: f.id, item: f.item, provider: f.provider, amountUsd: f.amountMicroUsd / 1_000_000 }))} />
      </Card>

      <div>
        <h2 className="mb-3 font-display text-[19px] font-bold">Últimos 6 meses</h2>
        <DataTable columns={[{ label: "Mês" }, { label: "Receita", numeric: true }, { label: "Custo (est.)", numeric: true }, { label: "Margem (est.)", numeric: true }]}>
          {history.map((m, i) => {
            const p = past[i]!;
            return (
              <Tr key={m} bad={p.marginMinor < 0}>
                <Td className="first-letter:uppercase">{m === month ? <b>{monthLabel(m)}</b> : <Link href={`/admin/financeiro?mes=${m}`}>{monthLabel(m)}</Link>}</Td>
                <Td numeric>{formatBrl(p.revenueMinor)}</Td>
                <Td numeric muted>{formatUsd(p.costMicroUsd)}</Td>
                <Td numeric><b className={p.marginMinor < 0 ? "text-danger-text" : "text-success-text"}>{formatBrl(p.marginMinor)}</b></Td>
              </Tr>
            );
          })}
        </DataTable>
      </div>
    </AdminPage>
  );
}
