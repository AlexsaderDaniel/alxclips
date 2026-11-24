import { formatBrl, formatUsd, monthOverview } from "@alx/admin";
import { getPool } from "@/lib/db";
import { currentMonth } from "../month";

export const dynamic = "force-dynamic";

export default async function Mes({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const month = currentMonth((await searchParams).mes);
  const o = await monthOverview(getPool(), month);
  return (
    <main>
      <h1>Visão do mês ({month})</h1>
      <p>Receita: <strong>{formatBrl(o.revenueMinor)}</strong> (mês anterior: {formatBrl(o.previous.revenueMinor)})</p>
      <p>Custo: <strong>{formatUsd(o.costMicroUsd)}</strong> (mês anterior: {formatUsd(o.previous.costMicroUsd)})</p>
      <p>Margem estimada: <strong>{formatBrl(o.marginMinor)}</strong></p>
      <p><small>Custo em dólar convertido por câmbio fixo configurado (FX_USD_BRL): a margem é uma estimativa.</small></p>
    </main>
  );
}
