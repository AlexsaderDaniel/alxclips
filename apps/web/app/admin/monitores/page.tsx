import { liveMonitors } from "@alx/admin";
import { AdminHead, AdminPage, DataTable, Td, Tr } from "@/components/admin/ui";
import { StatusChip, type MonitorStatus } from "@/components/ui/chips";
import { getPool } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function Monitores() {
  const rows = await liveMonitors(getPool());
  return (
    <AdminPage>
      <AdminHead kicker="Admin · Monitores ao vivo" question="O que está rodando agora?" note="Sem sinal há mais de 45 s = monitor travado (fica em vermelho)." />
      <DataTable columns={[{ label: "Canal" }, { label: "Estado" }, { label: "Último sinal", numeric: true }, { label: "Cortes na última hora", numeric: true }]} empty="Nenhum monitor ativo.">
        {rows.map((r) => {
          const stale = r.staleSec !== null && r.staleSec > 45;
          return (
            <Tr key={r.monitorId} bad={stale}>
              <Td><b>@{r.channel}</b></Td>
              <Td><StatusChip status={r.status as MonitorStatus} /></Td>
              <Td numeric muted>{r.staleSec === null ? "—" : `há ${r.staleSec} s`}</Td>
              <Td numeric>{r.momentsLastHour}</Td>
            </Tr>
          );
        })}
      </DataTable>
    </AdminPage>
  );
}
