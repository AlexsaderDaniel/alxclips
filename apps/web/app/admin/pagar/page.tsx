import { formatUsd, limitsAndPauses, payablesByProvider } from "@alx/admin";
import { AdminHead, AdminPage, Card, Chip, DonutProgress, FX_NOTE } from "@/components/admin/ui";
import { getPool } from "@/lib/db";
import { JsonForm } from "../json-form";
import { currentMonth } from "../month";

export const dynamic = "force-dynamic";

export default async function Pagar({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const month = currentMonth((await searchParams).mes);
  const [rows, { limits }] = await Promise.all([payablesByProvider(getPool(), month, new Date()), limitsAndPauses(getPool())]);
  // limite mensal por provedor, quando existir
  const limitOf = (provider: string) => limits.find((l) => l.scope === "provider" && l.provider === provider && l.period === "month")?.limitMicroUsd;
  const spent = rows.reduce((s, r) => s + r.spentMicroUsd, 0);
  const forecast = rows.reduce((s, r) => s + r.forecastMicroUsd, 0);
  const over = rows.filter((r) => { const l = limitOf(r.provider); return l !== undefined && r.spentMicroUsd > l; }).length;
  return (
    <AdminPage>
      <AdminHead kicker="Admin · A pagar" question="Quanto vou pagar aos provedores?" note={`${FX_NOTE} · ${month}`} />
      <div className="grid grid-cols-3 gap-4">
        <Card><div className="text-[13px] font-semibold text-text-2">Gasto acumulado</div><div className="mt-1.5 font-display text-[34px] font-extrabold">{formatUsd(spent)}</div></Card>
        <Card><div className="text-[13px] font-semibold text-text-2">Previsão do mês <span className="text-text-3">· est.</span></div><div className="mt-1.5 font-display text-[34px] font-extrabold">{formatUsd(forecast)}</div></Card>
        <Card><div className="text-[13px] font-semibold text-text-2">Provedores acima do limite</div><div className={`mt-1.5 font-display text-[34px] font-extrabold ${over ? "text-danger-text" : ""}`}>{over}</div></Card>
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
