import Link from "next/link";
import { formatBrl, formatUsd, limitsAndPauses, monthOverview, payablesByProvider } from "@alx/admin";
import { AdminHead, AdminPage, Card, Chip, DataTable, DonutProgress, FX_NOTE, KpiCard, Td, Tr, type Tone } from "@/components/admin/ui";
import { getPool } from "@/lib/db";
import { JsonForm } from "../json-form";
import { currentMonth, lastMonths, monthLabel, shiftMonth } from "../month";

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
  const thisMonth = currentMonth();
  const isCurrent = month === thisMonth;
  const pool = getPool();
  const history = lastMonths(month, 6);
  const [o, rows, { limits }, past] = await Promise.all([
    monthOverview(pool, month),
    payablesByProvider(pool, month, new Date()),
    limitsAndPauses(pool),
    Promise.all(history.map((m) => monthOverview(pool, m))),
  ]);
  // limite mensal por provedor, quando existir
  const limitOf = (provider: string) => limits.find((l) => l.scope === "provider" && l.provider === provider && l.period === "month")?.limitMicroUsd;
  const spent = rows.reduce((s, r) => s + r.spentMicroUsd, 0);
  const forecast = rows.reduce((s, r) => s + r.forecastMicroUsd, 0);
  const over = rows.filter((r) => { const l = limitOf(r.provider); return l !== undefined && r.spentMicroUsd > l; }).length;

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

      <div>
        <h2 className="mb-3 font-display text-[19px] font-bold">Para onde vai o dinheiro</h2>
        <div className="grid grid-cols-3 gap-4">
          <Card><div className="text-[13px] font-semibold text-text-2">Gasto acumulado</div><div className="mt-1.5 font-display text-[34px] font-extrabold">{formatUsd(spent)}</div></Card>
          <Card><div className="text-[13px] font-semibold text-text-2">Previsão do mês <span className="text-text-3">· est.</span></div><div className="mt-1.5 font-display text-[34px] font-extrabold">{formatUsd(forecast)}</div></Card>
          <Card><div className="text-[13px] font-semibold text-text-2">Provedores acima do limite</div><div className={`mt-1.5 font-display text-[34px] font-extrabold ${over ? "text-danger-text" : ""}`}>{over}</div></Card>
        </div>
      </div>

      {rows.length === 0 ? (
        <Card className="py-10 text-center text-text-2">Nenhum custo registrado neste mês.</Card>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(230px,1fr))] gap-4">
          {rows.map((r) => {
            const limit = limitOf(r.provider);
            const acc = limit ? r.spentMicroUsd / limit : 0;
            const fc = limit ? r.forecastMicroUsd / limit : 0;
            const color = !limit ? "#8f929d" : acc >= 1 ? "#ff6464" : fc >= 1 ? "#f2c14e" : "#5fd38d";
            return (
              <Card key={r.provider} className="flex flex-col items-center gap-3.5 px-5 pb-[18px]">
                <div className="flex min-h-[84px] w-full flex-col items-start gap-2">
                  <div className="text-[15px] font-bold">{r.provider}</div>
                  <Chip tone={!limit ? "neutral" : acc >= 1 ? "bad" : fc >= 1 ? "warn" : "good"}>{!limit ? "Sem limite definido" : acc >= 1 ? "Acima do limite" : fc >= 1 ? "Previsão acima do limite" : "Dentro do limite"}</Chip>
                </div>
                {limit ? <DonutProgress acc={acc} forecast={fc} color={color} label={`${r.provider}: ${Math.round(acc * 100)}% do limite mensal gasto`} /> : <div className="flex h-40 items-center text-center text-[13px] text-text-3">Crie um limite mensal em “Alertas e limites” para ver o anel.</div>}
                <div className="mt-auto flex w-full flex-col gap-1.5 border-t border-[#212126] pt-3 text-[12.5px]">
                  <div className="flex justify-between"><span className="text-text-2">Acumulado</span><b>{formatUsd(r.spentMicroUsd)}</b></div>
                  <div className="flex justify-between"><span className="text-text-2">Previsão (est.)</span><b>{formatUsd(r.forecastMicroUsd)}</b></div>
                  <div className="flex justify-between text-text-3"><span>Limite</span><span>{limit ? formatUsd(limit) : "—"}</span></div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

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

      <Card>
        <div className="mb-3 text-base font-bold">Registrar custo fixo <span className="text-[13px] font-normal text-text-3">(ex.: mensalidade do VPS)</span></div>
        <JsonForm
          endpoint="/api/admin/fixed-costs" submit="Registrar" hidden={{ month }}
          fields={[
            { name: "provider", label: "Provedor", placeholder: "vps" },
            { name: "item", label: "Item", placeholder: "mensalidade" },
            { name: "amountMicroUsd", label: "Valor (micro-USD)", type: "number" },
          ]}
        />
      </Card>
    </AdminPage>
  );
}
