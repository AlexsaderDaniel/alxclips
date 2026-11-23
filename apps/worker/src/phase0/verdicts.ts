import { readFile } from "node:fs/promises";
import type { Pool } from "pg";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Importa o CSV de revisão: coluna `veredito` com `s` (aprovado) ou `n` (descartado); vazio fica pendente.
 * Valida o arquivo inteiro antes de gravar; reimportar substitui o veredito anterior do mesmo usuário.
 */
export async function importVerdicts(pool: Pool, userId: string, csvPath: string): Promise<{ imported: number }> {
  const lines = (await readFile(csvPath, "utf8")).split(/\r?\n/);
  const rows: { lineNo: number; momentId: string; decision: "approved" | "discarded" }[] = [];
  for (let i = 1; i < lines.length; i++) {
    const text = lines[i] as string;
    if (!text.trim()) continue;
    const cols = text.split(",");
    const verdict = (cols[4] ?? "").trim().toLowerCase();
    if (verdict === "") continue;
    if (verdict !== "s" && verdict !== "n") {
      throw new Error(`linha ${i + 1}: veredito inválido "${(cols[4] ?? "").trim()}" (use s ou n)`);
    }
    rows.push({ lineNo: i + 1, momentId: (cols[0] ?? "").trim(), decision: verdict === "s" ? "approved" : "discarded" });
  }

  const wellFormed = rows.map((r) => r.momentId).filter((id) => UUID.test(id));
  const existing = new Set<string>(
    (await pool.query("SELECT id FROM moments WHERE id = ANY($1::uuid[])", [wellFormed])).rows.map((r) => r.id as string),
  );
  for (const r of rows) {
    if (!existing.has(r.momentId.toLowerCase())) throw new Error(`linha ${r.lineNo}: momento ${r.momentId} não encontrado`);
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const r of rows) {
      await client.query("DELETE FROM moment_feedback WHERE moment_id = $1 AND user_id = $2", [r.momentId, userId]);
      await client.query("INSERT INTO moment_feedback (moment_id, user_id, decision) VALUES ($1, $2, $3)", [r.momentId, userId, r.decision]);
      await client.query("UPDATE moments SET state = $2, decided_at = now() WHERE id = $1", [r.momentId, r.decision]);
    }
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
  return { imported: rows.length };
}

/** aprovados ÷ (aprovados + descartados); pendentes ficam fora. `rate` é null sem nenhuma decisão. */
export async function approvalRate(
  pool: Pool,
  monitorIds: string[],
): Promise<{ approved: number; discarded: number; rate: number | null }> {
  const r = (
    await pool.query(
      `SELECT count(*) FILTER (WHERE state = 'approved')::int AS approved,
              count(*) FILTER (WHERE state = 'discarded')::int AS discarded
       FROM moments WHERE monitor_id = ANY($1::uuid[])`,
      [monitorIds],
    )
  ).rows[0];
  const decided = r.approved + r.discarded;
  return { approved: r.approved, discarded: r.discarded, rate: decided === 0 ? null : r.approved / decided };
}
