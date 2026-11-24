import { liveMonitors } from "@alx/admin";
import { getPool } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function Monitores() {
  const rows = await liveMonitors(getPool());
  return (
    <main>
      <h1>Monitores ao vivo</h1>
      <table>
        <thead><tr><th>Canal</th><th>Estado</th><th>Último sinal</th><th>Cortes na última hora</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.monitorId} style={r.staleSec !== null && r.staleSec > 45 ? { color: "#b00020" } : undefined}>
              <td>{r.channel}</td><td>{r.status}</td><td>{r.staleSec === null ? "—" : `há ${r.staleSec} s`}</td><td>{r.momentsLastHour}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && <p>Nenhum monitor ativo.</p>}
    </main>
  );
}
