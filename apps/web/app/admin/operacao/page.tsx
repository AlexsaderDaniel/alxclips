import { failedCuts, formatUsd, jobsOverview, limitsAndPauses, liveMonitors } from "@alx/admin";
import { AdminHead, AdminPage, Card, Chip, DataTable, Td, Tr } from "@/components/admin/ui";
import { StatusChip, type MonitorStatus } from "@/components/ui/chips";
import { getPool } from "@/lib/db";
import { requirePageSession } from "@/lib/page-session";
import { JsonForm } from "../json-form";

export const dynamic = "force-dynamic";

const TYPE: Record<string, string> = { cut: "Cortes", render: "Exportações", tts: "Narração", stt: "Legendas", ai_video: "Vídeo de IA" };
const who = (l: { scope: string; userLogin?: string | null; provider?: string | null }) =>
  l.scope === "user" ? `Usuário ${l.userLogin ?? "excluído"}` : l.scope === "provider" ? `Provedor ${l.provider ?? "?"}` : "Tudo";
const per = (period: string) => (period === "day" ? "por dia" : "por mês");
const when = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const H2 = "mt-3 font-display text-[21px] font-bold";

export default async function Operacao() {
  await requirePageSession("admin");
  const pool = getPool();
  const [monitors, jobs, cuts, { limits, pauses, alerts }] = await Promise.all([liveMonitors(pool), jobsOverview(pool), failedCuts(pool), limitsAndPauses(pool)]);
  return (
    <AdminPage>
      <AdminHead kicker="Admin · Operação" question="Tem algo parado, falhando ou passando do limite?" />

      {pauses.map((p) => (
        <Card key={p.id} className="flex flex-wrap items-center gap-4 border-warning/40">
          <Chip tone="warn">Pausado</Chip>
          <div className="min-w-[200px] flex-1"><b>{who(p)}</b><div className="text-[13px] text-text-2">{p.reason}</div></div>
          <JsonForm endpoint={`/api/admin/pauses/${p.id}/release`} submit="Liberar" fields={[]} />
        </Card>
      ))}
      {alerts.length > 0 && (
        <>
          <h2 className={H2}>Avisos de custo (30 dias)</h2>
          <DataTable columns={[{ label: "Quando" }, { label: "Vale para" }, { label: "Gasto", numeric: true }, { label: "Limite", numeric: true }]}>
            {alerts.map((a) => (
              <Tr key={a.id} bad>
                <Td muted>{when(a.createdAt)}</Td>
                <Td><b>{who(a)}</b> <span className="text-xs text-text-3">{per(a.period)}</span></Td>
                <Td numeric>{formatUsd(a.spentMicroUsd)}</Td>
                <Td numeric muted>{formatUsd(a.limitMicroUsd)}</Td>
              </Tr>
            ))}
          </DataTable>
        </>
      )}

      <h2 className={H2}>Monitores</h2>
      <DataTable columns={[{ label: "Canal" }, { label: "Dono" }, { label: "Estado" }, { label: "Último sinal", numeric: true }, { label: "Cortes na última hora", numeric: true }]} empty="Nenhum monitor ativo nem com erro.">
        {monitors.map((m) => {
          const error = m.status === "error";
          // sem sinal há mais de 45 s = monitor travado
          const stale = !error && m.staleSec !== null && m.staleSec > 45;
          return (
            <Tr key={m.monitorId} bad={error || stale}>
              <Td><b>@{m.channel}</b>{error && <div className="text-[12.5px] text-danger-text">{m.errorMessage ?? "Parou com erro, sem mensagem."}</div>}</Td>
              <Td muted>{m.owner}</Td>
              <Td><StatusChip status={m.status as MonitorStatus} /></Td>
              <Td numeric muted>{m.staleSec === null ? "—" : `há ${m.staleSec} s`}</Td>
              <Td numeric>{m.momentsLastHour}</Td>
            </Tr>
          );
        })}
      </DataTable>

      <h2 className={H2}>Cortes sem vídeo (24 h)</h2>
      <DataTable columns={[{ label: "Canal" }, { label: "Dono" }, { label: "O que houve" }, { label: "Trecho de", numeric: true }]} empty="Todo corte das últimas 24 h ficou pronto.">
        {cuts.map((c) => (
          <Tr key={c.momentId} bad>
            <Td><b>@{c.channel}</b></Td>
            <Td muted>{c.owner}</Td>
            <Td>{c.lost ? "O trecho saiu do buffer antes de cortar" : "O vídeo não foi gerado"}</Td>
            <Td numeric muted>{when(c.endedAt)}</Td>
          </Tr>
        ))}
      </DataTable>

      <h2 className={H2}>Filas</h2>
      <DataTable columns={[{ label: "Tipo" }, { label: "Na fila", numeric: true }, { label: "Rodando", numeric: true }, { label: "Falhas em 24 h", numeric: true }]} empty="Nenhuma exportação ainda.">
        {jobs.map((r) => (
          <Tr key={r.type} bad={r.failed24h > 0}>
            <Td><b>{TYPE[r.type] ?? r.type}</b></Td>
            <Td numeric>{r.queued}</Td>
            <Td numeric>{r.running}</Td>
            <Td numeric>{r.failed24h ? <Chip tone="bad">{r.failed24h}</Chip> : <span className="text-text-3">0</span>}</Td>
          </Tr>
        ))}
      </DataTable>

      <h2 className={H2}>Limites de custo</h2>
      <DataTable columns={[{ label: "Vale para" }, { label: "Período" }, { label: "Limite", numeric: true }, { label: "Ao passar" }, { label: "" }]} empty="Nenhum limite configurado.">
        {limits.map((l) => (
          <Tr key={l.id}>
            <Td><b>{who(l)}</b></Td>
            <Td muted>{per(l.period)}</Td>
            <Td numeric>{formatUsd(l.limitMicroUsd)}</Td>
            <Td><Chip tone={l.action === "pause" ? "warn" : "neutral"}>{l.action === "pause" ? "Pausar" : "Só alertar"}</Chip></Td>
            <Td numeric>
              <JsonForm endpoint={`/api/admin/limits/${l.id}`} method="DELETE" submit="Excluir" danger fields={[]} confirm={`Excluir o limite de ${formatUsd(l.limitMicroUsd)} (${who(l)})? Se ele pausou algo, a pausa é liberada.`} />
            </Td>
          </Tr>
        ))}
      </DataTable>
      <Card>
        <div className="mb-3 text-base font-bold">Novo limite</div>
        <JsonForm
          endpoint="/api/admin/limits" submit="Criar limite"
          fields={[
            { name: "scope", label: "Vale para", type: "select", options: [["global", "Tudo"], ["provider", "Um provedor"], ["user", "Um usuário"]] },
            { name: "provider", label: "Provedor (se for o caso)" },
            { name: "userId", label: "Id do usuário (se for o caso)" },
            { name: "period", label: "Período", type: "select", options: [["day", "Dia"], ["month", "Mês"]] },
            { name: "limitMicroUsd", label: "Limite (micro-USD)", type: "number" },
            { name: "action", label: "Ação", type: "select", options: [["alert", "Só alertar"], ["pause", "Pausar"]] },
          ]}
        />
      </Card>
    </AdminPage>
  );
}
