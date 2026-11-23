import type { Pool } from "pg";
import { guard, isUuid, json, readJson } from "./http";
import { requireUser } from "./session";

export type ProfileDeps = { pool: Pool; secret?: string };

const MOMENT_TYPES = ["chat_spike", "laughter", "scream", "hype"];

const COLUMNS = `id, name, moment_types, sensitivity::float AS sensitivity, min_duration_ms, max_duration_ms,
                 pad_before_ms, pad_after_ms, min_gap_ms, aspect, is_default`;

type Row = Record<string, unknown>;
const view = (r: Row) => ({
  id: r.id, name: r.name, momentTypes: r.moment_types, sensitivity: r.sensitivity,
  minDurationMs: r.min_duration_ms, maxDurationMs: r.max_duration_ms, padBeforeMs: r.pad_before_ms,
  padAfterMs: r.pad_after_ms, minGapMs: r.min_gap_ms, aspect: r.aspect, isDefault: r.is_default,
});

type Valid = {
  name: string; momentTypes: string[]; sensitivity: number; minDurationMs: number; maxDurationMs: number;
  padBeforeMs: number; padAfterMs: number; minGapMs: number; aspect: "9:16" | "16:9"; isDefault: boolean;
};

const isInt = (v: unknown, min: number, max = 3_600_000): v is number => typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;

/** Valida o corpo; devolve o perfil limpo ou a mensagem (pt-BR) do primeiro erro. */
export function parseProfile(b: Record<string, unknown> | null): { ok: true; value: Valid } | { ok: false; error: string } {
  if (!b) return { ok: false, error: "Corpo inválido." };
  if (typeof b.name !== "string" || !b.name.trim() || b.name.length > 80) return { ok: false, error: "Dê um nome ao perfil (até 80 letras)." };
  if (typeof b.sensitivity !== "number" || !(b.sensitivity >= 0 && b.sensitivity <= 1)) return { ok: false, error: "A sensibilidade vai de 0 a 1." };
  if (!isInt(b.minDurationMs, 5000)) return { ok: false, error: "A duração mínima é de pelo menos 5 segundos." };
  if (!isInt(b.maxDurationMs, 5000) || b.maxDurationMs < b.minDurationMs) return { ok: false, error: "A duração máxima não pode ser menor que a mínima." };
  if (!isInt(b.padBeforeMs, 0)) return { ok: false, error: "A margem antes do pico não pode ser negativa." };
  if (!isInt(b.padAfterMs, 0)) return { ok: false, error: "A margem depois do pico não pode ser negativa." };
  if (!isInt(b.minGapMs, 0)) return { ok: false, error: "O intervalo entre cortes não pode ser negativo." };
  if (b.aspect !== "9:16" && b.aspect !== "16:9") return { ok: false, error: "O formato deve ser 9:16 ou 16:9." };
  if (!Array.isArray(b.momentTypes) || b.momentTypes.length === 0 || !b.momentTypes.every((t) => typeof t === "string" && MOMENT_TYPES.includes(t))) {
    return { ok: false, error: "Escolha pelo menos um tipo de momento válido." };
  }
  return {
    ok: true,
    value: {
      name: b.name.trim(), momentTypes: [...new Set(b.momentTypes as string[])], sensitivity: b.sensitivity,
      minDurationMs: b.minDurationMs, maxDurationMs: b.maxDurationMs, padBeforeMs: b.padBeforeMs, padAfterMs: b.padAfterMs,
      minGapMs: b.minGapMs, aspect: b.aspect, isDefault: b.isDefault === true,
    },
  };
}

async function ensureDefault(pool: Pool, userId: string): Promise<void> {
  await pool.query(
    `INSERT INTO cut_profiles (user_id, name, is_default)
     SELECT $1, 'padrão', true WHERE NOT EXISTS (SELECT 1 FROM cut_profiles WHERE user_id = $1)
     ON CONFLICT DO NOTHING`,
    [userId],
  );
}

export function handleListProfiles(req: Request, d: ProfileDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d.secret);
    await ensureDefault(d.pool, s.userId);
    const rows = (await d.pool.query(`SELECT ${COLUMNS} FROM cut_profiles WHERE user_id = $1 ORDER BY is_default DESC, created_at`, [s.userId])).rows;
    return json(200, rows.map(view));
  });
}

export function handleCreateProfile(req: Request, d: ProfileDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d.secret);
    const p = parseProfile(await readJson(req));
    if (!p.ok) return json(422, { error: p.error });
    const v = p.value;
    const r = await d.pool.query(
      `INSERT INTO cut_profiles (user_id, name, moment_types, sensitivity, min_duration_ms, max_duration_ms, pad_before_ms, pad_after_ms, min_gap_ms, aspect, is_default)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,false) RETURNING ${COLUMNS}`,
      [s.userId, v.name, v.momentTypes, v.sensitivity, v.minDurationMs, v.maxDurationMs, v.padBeforeMs, v.padAfterMs, v.minGapMs, v.aspect],
    );
    return json(201, view(r.rows[0]));
  });
}

export function handleUpdateProfile(req: Request, profileId: string, d: ProfileDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d.secret);
    if (!isUuid(profileId)) return json(404, { error: "Perfil não encontrado." });
    const own = await d.pool.query("SELECT 1 FROM cut_profiles WHERE id = $1 AND user_id = $2", [profileId, s.userId]);
    if (!own.rowCount) return json(404, { error: "Perfil não encontrado." });
    const p = parseProfile(await readJson(req));
    if (!p.ok) return json(422, { error: p.error });
    const v = p.value;
    const client = await d.pool.connect();
    try {
      await client.query("BEGIN");
      if (v.isDefault) await client.query("UPDATE cut_profiles SET is_default = false WHERE user_id = $1 AND id <> $2", [s.userId, profileId]);
      const r = await client.query(
        `UPDATE cut_profiles SET name = $3, moment_types = $4, sensitivity = $5, min_duration_ms = $6, max_duration_ms = $7,
           pad_before_ms = $8, pad_after_ms = $9, min_gap_ms = $10, aspect = $11, is_default = is_default OR $12
         WHERE id = $1 AND user_id = $2 RETURNING ${COLUMNS}`,
        [profileId, s.userId, v.name, v.momentTypes, v.sensitivity, v.minDurationMs, v.maxDurationMs, v.padBeforeMs, v.padAfterMs, v.minGapMs, v.aspect, v.isDefault],
      );
      await client.query("COMMIT");
      return json(200, view(r.rows[0]));
    } catch (err) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  });
}