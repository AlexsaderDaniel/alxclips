import { formatUsd, limitsAndPauses } from "@alx/admin";
import { AdminHead, AdminPage, Card, Chip, DataTable, Td, Tr } from "@/components/admin/ui";
import { getPool } from "@/lib/db";
import { JsonForm } from "../json-form";

export const dynamic = "force-dynamic";

const who = (l: { scope: string; userLogin?: string | null; provider?: string | null }) =>
  l.scope === "user" ? `Usuário ${l.userLogin}` : l.scope === "provider" ? `Provedor ${l.provider}` : "Tudo";

export default async function Alertas() {
  const { limits, pauses } = await limitsAndPauses(getPool());
  return (
    <AdminPage>
      <AdminHead kicker="Admin · Alertas e limites" question="O que está pausado e onde estão os tetos de gasto?" />

      <div className="font-display text-[21px] font-bold">Pausas em vigor</div>
      {pauses.length === 0 ? (
        <Card className="text-text-2">Nenhuma pausa agora. Tudo liberado.</Card>
      ) : (
        <div className="flex flex-col gap-3">
          {pauses.map((p) => (
            <Card key={p.id} className="flex flex-wrap items-center gap-4 border-warning/40">
              <Chip tone="warn">Pausado</Chip>
              <div className="min-w-[200px] flex-1"><b>{who(p)}</b><div className="text-[13px] text-text-2">{p.reason}</div></div>
              <JsonForm endpoint={`/api/admin/pauses/${p.id}/release`} submit="Liberar" fields={[]} />
            </Card>
          ))}
        </div>
      )}

      <div className="mt-2 font-display text-[21px] font-bold">Limites</div>
      <DataTable columns={[{ label: "Vale para" }, { label: "Período" }, { label: "Limite", numeric: true }, { label: "Ao passar" }]} empty="Nenhum limite configurado.">
        {limits.map((l) => (
          <Tr key={l.id}>
            <Td><b>{who(l)}</b></Td>
            <Td muted>{l.period === "day" ? "por dia" : "por mês"}</Td>
            <Td numeric>{formatUsd(l.limitMicroUsd)}</Td>
            <Td><Chip tone={l.action === "pause" ? "warn" : "neutral"}>{l.action === "pause" ? "Pausar" : "Só alertar"}</Chip></Td>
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
