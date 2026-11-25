import Link from "next/link";
import { formatBrl, formatUsd, limitsAndPauses, microUsdToBrlMinor, monthOverview, payablesByProvider, recurringCostsOfMonth } from "@alx/admin";
import { AdminHead, AdminPage, Card, Chip, DataTable, FX_NOTE, KpiCard, Td, Tr, type Tone } from "@/components/admin/ui";
import { getPool } from "@/lib/db";
import { currentMonth, lastMonths, monthLabel, monthShort, shiftMonth } from "../month";
import { Despesas } from "./despesas";
import { MonthsChart } from "./months-chart";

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
  const [o, usage, recurring, { limits }, past] = await Promise.all([
    monthOverview(pool, month),
    payablesByProvider(pool, month, new Date()),
    recurringCostsOfMonth(pool, month),
    limitsAndPauses(pool),
    Promise.all(history.map((m) => monthOverview(pool, m))),
  ]);
  // limite mensal por provedor, quando existir
  const limitOf = (provider: string) => limits.find((l) => l.scope === "provider" && l.provider === provider && l.period === "month")?.limitMicroUsd;
  const usageRows = usage.filter((r) => r.spentMicroUsd > 0 || r.forecastMicroUsd > 0);
  const fixedMinor = recurring.reduce((s, r) => s + r.amountMinor, 0);
  const usageForecastMinor = usageRows.reduce((s, r) => s + microUsdToBrlMinor(r.forecastMicroUsd), 0);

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
        <KpiCard label="Custo" tag="R$ · est." value={formatBrl(microUsdToBrlMinor(o.costMicroUsd))} sub="Despesas fixas + uso das APIs" delta={delta(o.costMicroUsd, o.previous.costMicroUsd, false)} prev={formatBrl(microUsdToBrlMinor(o.previous.costMicroUsd))} />
        <KpiCard label="Margem" tag="R$ · est." value={formatBrl(o.marginMinor)} sub="Receita menos custo" delta={o.marginMinor < 0 ? { text: "no vermelho", tone: "bad" } : { text: "no azul", tone: "good" }} />
      </div>

      <Card>
        <div className="mb-5 flex items-baseline justify-between gap-4">
          <h2 className="font-display text-[19px] font-bold">Despesas</h2>
          <div className="text-[13px] text-text-2">Previsto para o mês <b className="ml-1 font-display text-[22px] text-text">{formatBrl(fixedMinor + usageForecastMinor)}</b></div>
        </div>

        <div className="mb-2 flex items-baseline justify-between text-[13px] font-semibold text-text-2">
          <span>Todo mês <span className="font-normal text-text-3">· você cadastra (assinaturas, servidor...)</span></span>
          <span className="text-text-3">{formatBrl(fixedMinor)}</span>
        </div>
        <Despesas month={month} rows={recurring.map((r) => ({ id: r.id, name: r.name, amountBrl: r.amountMinor / 100, dueDay: r.dueDay, estimated: r.estimated }))} />

        <div className="mb-2 mt-7 flex items-baseline justify-between text-[13px] font-semibold text-text-2">
          <span>Por uso <span className="font-normal text-text-3">· calculado sozinho (APIs e processamento)</span></span>
          <span className="text-text-3">{formatBrl(usageForecastMinor)}</span>
        </div>
        <DataTable columns={[{ label: "Nome" }, { label: "Gasto até agora", numeric: true }, { label: "Previsão do mês", numeric: true }]} empty="Nenhum uso registrado neste mês.">
          {usageRows.map((r) => {
            const limit = limitOf(r.provider);
            const over = limit !== undefined && r.spentMicroUsd >= limit;
            return (
              <Tr key={r.provider} bad={over}>
                <Td><b>{r.provider}</b> {over && <Chip tone="bad">acima do limite</Chip>}</Td>
                <Td numeric>{formatBrl(microUsdToBrlMinor(r.spentMicroUsd))} <span className="ml-1 text-[12px] text-text-3">{formatUsd(r.spentMicroUsd)}</span></Td>
                <Td numeric muted>{formatBrl(microUsdToBrlMinor(r.forecastMicroUsd))} <span className="ml-1 text-[12px] text-text-3">{formatUsd(r.forecastMicroUsd)}</span></Td>
              </Tr>
            );
          })}
        </DataTable>
      </Card>

      <div>
        <h2 className="mb-3 font-display text-[19px] font-bold">Últimos 6 meses</h2>
        <MonthsChart
          current={month}
          months={history.map((m, i) => ({ month: m, short: monthShort(m), full: monthLabel(m), revenueBrl: past[i]!.revenueMinor / 100, costBrl: microUsdToBrlMinor(past[i]!.costMicroUsd) / 100, marginBrl: past[i]!.marginMinor / 100 })).reverse()}
        />
        <div className="mt-4" />
        <DataTable columns={[{ label: "Mês" }, { label: "Receita", numeric: true }, { label: "Custo (est.)", numeric: true }, { label: "Margem (est.)", numeric: true }]}>
          {history.map((m, i) => {
            const p = past[i]!;
            return (
              <Tr key={m} bad={p.marginMinor < 0}>
                <Td className="first-letter:uppercase">{m === month ? <b>{monthLabel(m)}</b> : <Link href={`/admin/financeiro?mes=${m}`}>{monthLabel(m)}</Link>}</Td>
                <Td numeric>{formatBrl(p.revenueMinor)}</Td>
                <Td numeric muted>{formatBrl(microUsdToBrlMinor(p.costMicroUsd))}</Td>
                <Td numeric><b className={p.marginMinor < 0 ? "text-danger-text" : "text-success-text"}>{formatBrl(p.marginMinor)}</b></Td>
              </Tr>
            );
          })}
        </DataTable>
      </div>
    </AdminPage>
  );
}
