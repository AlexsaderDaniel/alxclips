import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import type { S3Like } from "@alx/storage";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { transcribePending, type TranscribeFn } from "../src/transcribe/sweep";

let pool: Pool;
beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
});
afterAll(async () => {
  await pool.end();
});
beforeEach(async () => {
  await pool.query("TRUNCATE moments, monitors, projects, assets CASCADE");
});

const NOW = Date.UTC(2026, 10, 24, 12, 0, 0);
const s3 = { get: async () => Buffer.from("mp4-de-mentira") } as unknown as S3Like;
const fala = (text: string) => [{ start: 0, end: 4, text, no_speech: 0.02, logprob: -0.2 }];

let seq = 0;
/** Um momento com corte pronto (projeto + vídeo). */
async function corte(o: { ageH?: number; video?: boolean; deleted?: boolean; signals?: object } = {}): Promise<string> {
  const u = await seedUser(pool);
  const prof = (await pool.query("INSERT INTO cut_profiles (user_id, name) VALUES ($1,'p') RETURNING id", [u])).rows[0].id;
  seq++;
  const mon = (
    await pool.query(
      `INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status) VALUES ($1,$2,$3,'buffer',$4,'stopped') RETURNING id`,
      [u, `c${seq}`, `canal${seq}`, prof],
    )
  ).rows[0].id;
  const created = new Date(NOW - (o.ageH ?? 1) * 3_600_000);
  const m = (
    await pool.query(
      `INSERT INTO moments (monitor_id, start_ts, end_ts, peak_ts, score, reason, signals, source, created_at, deleted_at)
       VALUES ($1, $2::timestamptz, $2::timestamptz + interval '30 seconds', $2::timestamptz, 0.8, 'hype', $3, 'buffer', $4, $5) RETURNING id`,
      [mon, created, JSON.stringify(o.signals ?? { volume: 1 }), created, o.deleted ? created : null],
    )
  ).rows[0].id as string;
  const proj = (
    await pool.query(`INSERT INTO projects (user_id, moment_id, schema_version, doc) VALUES ($1,$2,'1','{}') RETURNING id`, [u, m])
  ).rows[0].id;
  if (o.video !== false) {
    await pool.query(
      `INSERT INTO assets (project_id, user_id, kind, origin, storage_key) VALUES ($1,$2,'video','live_buffer',$3)`,
      [proj, u, `cuts/${m}.mp4`],
    );
  }
  return m;
}
const signalsOf = async (id: string) => (await pool.query("SELECT signals FROM moments WHERE id = $1", [id])).rows[0].signals;

const deps = (transcribe: TranscribeFn, extra: { limit?: number; maxAgeDays?: number } = {}) => ({
  pool, s3, transcribe, model: "small", now: () => NOW, ...extra,
});
const ok =
  (text: string): TranscribeFn =>
  async (files) =>
    files.map((file) => ({ file, segments: fala(text) }));

describe("transcribePending (texto do corte como sinal)", () => {
  it("guarda o resumo em signals.transcript, sem apagar os outros sinais, e entrega o vídeo baixado ao Whisper", async () => {
    const id = await corte({ signals: { volume: 1, peakDb: -12 } });
    const vistos: string[] = [];
    const n = await transcribePending(
      deps(async (files) => (vistos.push(...files.map((f) => readFileSync(f, "utf8"))), files.map((file) => ({ file, segments: fala("não acredito nisso") })))),
    );
    expect(n).toBe(1);
    expect(vistos).toEqual(["mp4-de-mentira"]);
    const s = await signalsOf(id);
    expect(s).toMatchObject({ volume: 1, peakDb: -12 });
    expect(s.transcript).toMatchObject({ text: "não acredito nisso", words: 3, speechSec: 4, repeated: false, model: "small" });
    expect(typeof s.transcript.at).toBe("string");
  });

  it("não refaz quem já tem texto; ignora apagados, sem vídeo e com mais de 7 dias", async () => {
    const jaTem = await corte({ signals: { transcript: { text: "antigo", words: 1, speechSec: 1, repeated: false } } });
    await corte({ deleted: true });
    await corte({ video: false });
    await corte({ ageH: 24 * 8 });
    const novo = await corte();
    const pedidos: number[] = [];
    const n = await transcribePending(deps(async (files) => (pedidos.push(files.length), files.map((file) => ({ file, segments: fala("oi") })))));
    expect(n).toBe(1);
    expect(pedidos).toEqual([1]);
    expect((await signalsOf(novo)).transcript.text).toBe("oi");
    expect((await signalsOf(jaTem)).transcript.text).toBe("antigo");
  });

  it("falha num corte fica registrada (failed) e ele não é tentado de novo", async () => {
    const id = await corte();
    const t: TranscribeFn = async (files) => files.map((file) => ({ file, error: "áudio ilegível" }));
    expect(await transcribePending(deps(t))).toBe(0);
    expect((await signalsOf(id)).transcript).toMatchObject({ failed: true, error: "áudio ilegível" });
    let chamado = false;
    await transcribePending(deps(async (f) => ((chamado = true), f.map((file) => ({ file, segments: [] })))));
    expect(chamado).toBe(false);
  });

  it("se o Whisper nem sobe (Python faltando), não derruba nada nem marca os cortes: tenta de novo depois", async () => {
    const id = await corte();
    await expect(transcribePending(deps(async () => { throw new Error("python não encontrado"); }))).resolves.toBe(0);
    expect((await signalsOf(id)).transcript).toBeUndefined();
  });

  it("pega os mais novos primeiro e respeita o limite por rodada", async () => {
    const velho = await corte({ ageH: 5 });
    const meio = await corte({ ageH: 3 });
    const novo = await corte({ ageH: 1 });
    const n = await transcribePending(deps(ok("x y"), { limit: 2 }));
    expect(n).toBe(2);
    expect((await signalsOf(novo)).transcript).toBeDefined();
    expect((await signalsOf(meio)).transcript).toBeDefined();
    expect((await signalsOf(velho)).transcript).toBeUndefined();
  });
});
