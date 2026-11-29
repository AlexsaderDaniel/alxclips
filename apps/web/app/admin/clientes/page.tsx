import { formatBrl, formatUsd, usageByUser } from "@alx/admin";
import { AdminHead, AdminPage, Chip, DataTable, FX_NOTE, Td, Tr } from "@/components/admin/ui";
import { getPool } from "@/lib/db";
import { currentMonth } from "../month";

export const dynamic = "force-dynamic";

export default async function Clientes({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const month = currentMonth((await searchParams).mes);
  const rows = await usageByUser(getPool(), month);
  const names = new Map<string, { label: string; plan: string }>(
    (await getPool().query("SELECT u.id, COALESCE(u.display_name, '@' || u.twitch_login) AS label, p.name AS plan FROM users u JOIN plans p ON p.id = u.plan_id WHERE u.id = ANY($1::uuid[])", [rows.map((r) => r.userId)])).rows.map((r) => [r.id, { label: r.label, plan: r.plan }]),
  );
  return (
    <AdminPage>
      <AdminHead kicker="Admin · Uso por cliente" question="Quem custa mais do que paga?" note={`${FX_NOTE} · ${month}`} />
      <DataTable columns={[{ label: "Cliente" }, { label: "Custo (est.)", numeric: true }, { label: "Receita", numeric: true }, { label: "Margem", numeric: true }]} empty="Sem uso neste mês.">
        {rows.map((r) => {
          const n = names.get(r.userId);
          return (
            <Tr key={r.userId} bad={r.negative}>
              <Td><b>{n?.label ?? r.userId}</b> {n && <span className="text-xs text-text-3">· {n.plan}</span>}</Td>
              <Td numeric>{formatUsd(r.costMicroUsd)}</Td>
              <Td numeric>{formatBrl(r.revenueMinor)}</Td>
              <Td numeric><Chip tone={r.negative ? "bad" : "good"}>{formatBrl(r.marginMinor)}{r.negative ? " · prejuízo" : ""}</Chip></Td>
            </Tr>
          );
        })}
      </DataTable>
      <div className="text-[12.5px] text-text-3">Linhas em vermelho têm margem negativa: o custo estimado passa da receita. Quem dá mais prejuízo vem primeiro.</div>
    </AdminPage>
  );
}
