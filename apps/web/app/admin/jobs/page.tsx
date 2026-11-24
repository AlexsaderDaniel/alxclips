import { jobsOverview } from "@alx/admin";
import { getPool } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function Jobs() {
  const rows = await jobsOverview(getPool());
  return (
    <main>
      <h1>Jobs e filas</h1>
      <table>
        <thead><tr><th>Tipo</th><th>Na fila</th><th>Rodando</th><th>Falhas em 24 h</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.type}><td>{r.type}</td><td>{r.queued}</td><td>{r.running}</td><td style={r.failed24h ? { color: "#b00020" } : undefined}>{r.failed24h}</td></tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && <p>Nenhum job ainda.</p>}
    </main>
  );
}
