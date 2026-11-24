import { formatBrl, formatUsd, usageByUser } from "@alx/admin";
import { getPool } from "@/lib/db";
import { currentMonth } from "../month";

export const dynamic = "force-dynamic";

export default async function Clientes({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const month = currentMonth((await searchParams).mes);
  const rows = await usageByUser(getPool(), month);
  return (
    <main>
      <h1>Uso por cliente ({month})</h1>
      <table>
        <thead><tr><th>Cliente</th><th>Custo</th><th>Receita</th><th>Margem (estimativa)</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.userId} style={r.negative ? { color: "#b00020", fontWeight: 600 } : undefined}>
              <td>{r.userId}</td><td>{formatUsd(r.costMicroUsd)}</td><td>{formatBrl(r.revenueMinor)}</td>
              <td>{formatBrl(r.marginMinor)}{r.negative ? " (prejuízo)" : ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && <p>Sem uso neste mês.</p>}
    </main>
  );
}
