import { formatUsd, limitsAndPauses } from "@alx/admin";
import { getPool } from "@/lib/db";
import { JsonForm } from "../json-form";

export const dynamic = "force-dynamic";

export default async function Alertas() {
  const { limits, pauses } = await limitsAndPauses(getPool());
  return (
    <main>
      <h1>Alertas e limites</h1>
      <h2>Pausas em vigor</h2>
      {pauses.length === 0 ? <p>Nenhuma pausa agora.</p> : (
        <ul>
          {pauses.map((p) => (
            <li key={p.id}>
              {p.scope === "user" ? `Usuário ${p.userLogin}` : p.scope === "provider" ? `Provedor ${p.provider}` : "Tudo"}: {p.reason}
              <JsonForm endpoint={`/api/admin/pauses/${p.id}/release`} submit="Liberar" fields={[]} />
            </li>
          ))}
        </ul>
      )}
      <h2>Limites</h2>
      <ul>
        {limits.map((l) => (
          <li key={l.id}>
            {l.scope === "user" ? `Usuário ${l.userLogin}` : l.scope === "provider" ? `Provedor ${l.provider}` : "Tudo"} · {l.period === "day" ? "por dia" : "por mês"} · {formatUsd(l.limitMicroUsd)} · {l.action === "pause" ? "pausar" : "só alertar"}
          </li>
        ))}
        {limits.length === 0 && <li>Nenhum limite configurado.</li>}
      </ul>
      <h2>Novo limite</h2>
      <JsonForm
        endpoint="/api/admin/limits"
        submit="Criar limite"
        fields={[
          { name: "scope", label: "Vale para", type: "select", options: [["global", "Tudo"], ["provider", "Um provedor"], ["user", "Um usuário"]] },
          { name: "provider", label: "Provedor (se for o caso)" },
          { name: "userId", label: "Id do usuário (se for o caso)" },
          { name: "period", label: "Período", type: "select", options: [["day", "Dia"], ["month", "Mês"]] },
          { name: "limitMicroUsd", label: "Limite (micro-USD)", type: "number" },
          { name: "action", label: "Ação", type: "select", options: [["alert", "Só alertar"], ["pause", "Pausar"]] },
        ]}
      />
    </main>
  );
}
