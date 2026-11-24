import { jobsOverview } from "@alx/admin";
import { AdminHead, AdminPage, Chip, DataTable, Td, Tr } from "@/components/admin/ui";
import { getPool } from "@/lib/db";

export const dynamic = "force-dynamic";

const TYPE: Record<string, string> = { cut: "Cortes", render: "Exportações", tts: "Narração", stt: "Legendas", ai_video: "Vídeo de IA" };

export default async function Jobs() {
  const rows = await jobsOverview(getPool());
  return (
    <AdminPage>
      <AdminHead kicker="Admin · Jobs e filas" question="Tem algo travado ou falhando?" />
      <DataTable columns={[{ label: "Tipo" }, { label: "Na fila", numeric: true }, { label: "Rodando", numeric: true }, { label: "Falhas em 24 h", numeric: true }]} empty="Nenhum job ainda.">
        {rows.map((r) => (
          <Tr key={r.type} bad={r.failed24h > 0}>
            <Td><b>{TYPE[r.type] ?? r.type}</b> <span className="font-mono text-xs text-text-3">{r.type}</span></Td>
            <Td numeric>{r.queued}</Td>
            <Td numeric>{r.running}</Td>
            <Td numeric>{r.failed24h ? <Chip tone="bad">{r.failed24h}</Chip> : <span className="text-text-3">0</span>}</Td>
          </Tr>
        ))}
      </DataTable>
    </AdminPage>
  );
}
