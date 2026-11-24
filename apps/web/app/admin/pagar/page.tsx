import { formatUsd, payablesByProvider } from "@alx/admin";
import { getPool } from "@/lib/db";
import { JsonForm } from "../json-form";
import { currentMonth } from "../month";

export const dynamic = "force-dynamic";

export default async function Pagar({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const month = currentMonth((await searchParams).mes);
  const rows = await payablesByProvider(getPool(), month, new Date());
  return (
    <main>
      <h1>A pagar ({month})</h1>
      <table>
        <thead><tr><th>Provedor</th><th>Gasto até agora</th><th>Previsão do mês (estimativa)</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.provider}><td>{r.provider}</td><td>{formatUsd(r.spentMicroUsd)}</td><td>{formatUsd(r.forecastMicroUsd)}</td></tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && <p>Nenhum custo registrado neste mês.</p>}
      <h2>Registrar custo fixo (ex.: mensalidade do VPS)</h2>
      <JsonForm
        endpoint="/api/admin/fixed-costs"
        submit="Registrar"
        hidden={{ month }}
        fields={[
          { name: "provider", label: "Provedor", placeholder: "vps" },
          { name: "item", label: "Item", placeholder: "mensalidade" },
          { name: "amountMicroUsd", label: "Valor (micro-USD)", type: "number" },
        ]}
      />
    </main>
  );
}
