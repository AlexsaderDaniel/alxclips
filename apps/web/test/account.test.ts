import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { grant, debit } from "@alx/credits";
import example from "../../../packages/project/test/fixtures/exemplo-corte.v1.json";
import { handleLedger, handleListProjects } from "../lib/account";
import { sealSession, SESSION_COOKIE } from "../lib/session";

const SECRET = "s".repeat(40);
let pool: Pool;
beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
});
afterAll(async () => {
  await pool.end();
});
beforeEach(async () => {
  await pool.query("TRUNCATE users CASCADE");
});

const d = () => ({ pool, secret: SECRET });
async function as(userId: string) {
  const c = await sealSession({ userId, role: "user" }, SECRET);
  return new Request("http://x/", { headers: { cookie: `${SESSION_COOKIE}=${c}` } });
}

async function seedProject(userId: string, o: { title: string; channel?: string; reason?: string; exported?: boolean; updatedSecAgo?: number; deleted?: boolean; revision?: number; shelved?: boolean; edited?: boolean }) {
  let momentId: string | null = null;
  if (o.channel) {
    const prof = (await pool.query("INSERT INTO cut_profiles (user_id, name) VALUES ($1,'p') RETURNING id", [userId])).rows[0].id;
    const mon = (await pool.query(`INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status) VALUES ($1,$2,$3,'buffer',$4,'stopped') RETURNING id`, [userId, randomUUID().slice(0, 8), o.channel, prof])).rows[0].id;
    momentId = (await pool.query(`INSERT INTO moments (monitor_id, start_ts, end_ts, peak_ts, score, reason, source, state) VALUES ($1, now(), now() + interval '20 s', now(), 0.9, $2,'buffer','approved') RETURNING id`, [mon, o.reason ?? "chat_spike"])).rows[0].id;
  }
  const id = randomUUID();
  const doc: any = structuredClone(example);
  doc.id = id;
  await pool.query(
    `INSERT INTO projects (id, user_id, moment_id, title, schema_version, revision, doc, updated_at, deleted_at, shelved_at, edited_at)
     VALUES ($1,$2,$3,$4,'1.0.0',$8,$5, now() - ($6 || ' seconds')::interval, $7, $9, $10)`,
    [id, userId, momentId, o.title, JSON.stringify(doc), String(o.updatedSecAgo ?? 0), o.deleted ? new Date() : null, o.revision ?? 1, o.shelved ? new Date() : null, o.edited ? new Date() : null],
  );
  if (o.exported) await pool.query("INSERT INTO exports (project_id, project_revision, user_id, aspect, state) VALUES ($1,1,$2,'9:16','done')", [id, userId]);
  return id;
}

describe("lista de projetos", () => {
  it("devolve só os do usuário, mais recentes primeiro, com canal, motivo, duração e situação", async () => {
    const a = await seedUser(pool);
    const b = await seedUser(pool);
    const old = await seedProject(a, { title: "Antigo", updatedSecAgo: 500, exported: true, channel: "cellbit", reason: "laughter" });
    const assetId = (await pool.query("INSERT INTO assets (project_id, user_id, kind, origin, storage_key) VALUES ($1,$2,'video','live_buffer',$3) RETURNING id", [old, a, `k/${randomUUID()}`])).rows[0].id;
    const recent = await seedProject(a, { title: "Novo", updatedSecAgo: 5 });
    await seedProject(a, { title: "Apagado", deleted: true });
    await seedProject(b, { title: "De outro" });
    const res = await handleListProjects(await as(a), d());
    expect(res.status).toBe(200);
    const list = (await res.json()) as any[];
    expect(list.map((p) => p.id)).toEqual([recent, old]);
    expect(list[0]).toMatchObject({ title: "Novo", channelLogin: null, reason: null, state: "draft" });
    expect(list[1]).toMatchObject({ title: "Antigo", channelLogin: "cellbit", reason: "laughter", state: "exported" });
    expect(list[0].durationMs).toBeGreaterThan(0);
    expect(list[0].assetId).toBeNull(); // sem arquivo de vídeo vinculado
    expect(list[1].assetId).toBe(assetId);
    expect(typeof list[0].updatedAt).toBe("number");
  });

  it("projeto de um corte descartado não aparece (volta ao restaurar)", async () => {
    const a = await seedUser(pool);
    const p = await seedProject(a, { title: "Do descartado", channel: "cellbit", revision: 2, edited: true });
    const ids = async () => ((await (await handleListProjects(await as(a), d())).json()) as { id: string }[]).map((x) => x.id);
    expect(await ids()).toEqual([p]);
    await pool.query("UPDATE moments SET state = 'discarded' WHERE id = (SELECT moment_id FROM projects WHERE id = $1)", [p]);
    expect(await ids()).toEqual([]);
    await pool.query("UPDATE moments SET state = 'pending' WHERE id = (SELECT moment_id FROM projects WHERE id = $1)", [p]);
    expect(await ids()).toEqual([p]);
  });

  it("só aparece o projeto que foi para o editor: corte só aprovado (sem edição nem exportação) fica de fora; editado, exportado ou criado em branco aparece", async () => {
    const a = await seedUser(pool);
    const ids = async () => ((await (await handleListProjects(await as(a), d())).json()) as { id: string }[]).map((x) => x.id).sort();
    const soCorte = await seedProject(a, { title: "Só o corte", channel: "cellbit" });
    expect(await ids()).toEqual([]);
    // ajustar o início/fim pela aba Cortes sobe a revisão, mas não é ir para o editor: continua fora de Projetos
    await seedProject(a, { title: "Só ajustado em Cortes", channel: "cellbit", revision: 3 });
    expect(await ids()).toEqual([]);
    const editado = await seedProject(a, { title: "Editado", channel: "cellbit", revision: 2, edited: true });
    const exportado = await seedProject(a, { title: "Exportado", channel: "cellbit", exported: true });
    const emBranco = await seedProject(a, { title: "Em branco" });
    expect(await ids()).toEqual([editado, exportado, emBranco].sort());
    expect(await ids()).not.toContain(soCorte);
  });

  it("projeto tirado da lista (shelved_at) some até ser salvo de novo; a lista diz se ele veio de um corte", async () => {
    const a = await seedUser(pool);
    const p = await seedProject(a, { title: "Guardado", channel: "cellbit", revision: 3, shelved: true, edited: true });
    const list = async () => (await (await handleListProjects(await as(a), d())).json()) as { id: string; hasClip: boolean }[];
    expect(await list()).toEqual([]);
    await pool.query("UPDATE projects SET shelved_at = NULL WHERE id = $1", [p]);
    expect(await list()).toEqual([expect.objectContaining({ id: p, hasClip: true })]);
    const b = await seedProject(a, { title: "Em branco" });
    expect((await list()).find((x) => x.id === b)?.hasClip).toBe(false);
  });

  it("export que falhou não conta como exportado; sem sessão => 401", async () => {
    const a = await seedUser(pool);
    const p = await seedProject(a, { title: "X" });
    await pool.query("INSERT INTO exports (project_id, project_revision, user_id, aspect, state) VALUES ($1,1,$2,'9:16','failed')", [p, a]);
    expect(((await (await handleListProjects(await as(a), d())).json()) as any[])[0].state).toBe("draft");
    expect((await handleListProjects(new Request("http://x/"), d())).status).toBe(401);
  });
});

describe("extrato de créditos", () => {
  it("devolve saldo, uso do plano e lançamentos do mais novo ao mais antigo com o saldo depois de cada um", async () => {
    const a = await seedUser(pool, { login: "alice" });
    const b = await seedUser(pool);
    await grant(pool, a, 100, "admin_grant", `g:${a}`);
    const p = await seedProject(a, { title: "Pico de 82", channel: "mestre", exported: true });
    const exp = (await pool.query("SELECT id FROM exports WHERE project_id = $1", [p])).rows[0].id;
    await debit(pool, a, 4, "render", { type: "export", id: exp }, `export:${exp}`);
    await grant(pool, b, 7, "admin_grant", `g:${b}`);
    await pool.query("INSERT INTO assets (user_id, kind, origin, storage_key, size_bytes) VALUES ($1,'video','live_buffer',$2, 1073741824)", [a, `k/${randomUUID()}`]);

    const res = await handleLedger(await as(a), d());
    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    expect(body).toMatchObject({ balance: 96, plan: { name: "Beta fechado", includedHours: 100, storageGb: expect.any(Number) }, usedHours: 0 });
    expect(body.storageUsedGb).toBe(1);
    expect(body.entries).toHaveLength(2);
    expect(body.entries[0]).toMatchObject({ delta: -4, reason: "render", ref: "Pico de 82", balance: 96 });
    expect(body.entries[1]).toMatchObject({ delta: 100, reason: "admin_grant", ref: null, balance: 100 });
  });

  it("sem sessão => 401", async () => {
    expect((await handleLedger(new Request("http://x/"), d())).status).toBe(401);
  });
});

describe("prazos na lista de projetos", () => {
  it("corte vencido com vídeo exportado no prazo continua na lista, só para baixar", async () => {
    const a = await seedUser(pool);
    const p = await seedProject(a, { title: "Venceu", channel: "cellbit", exported: true });
    await pool.query("UPDATE exports SET expires_at = now() + interval '3 days' WHERE project_id = $1", [p]);
    await pool.query("UPDATE moments SET state = 'approved', deleted_at = now() WHERE id = (SELECT moment_id FROM projects WHERE id = $1)", [p]);
    await pool.query("UPDATE assets SET deleted_at = now() WHERE project_id = $1", [p]);
    const [item] = (await (await handleListProjects(await as(a), { pool, secret: SECRET })).json()) as Record<string, unknown>[];
    expect(item).toMatchObject({ title: "Venceu", expired: true, state: "exported", cutExpiresAt: null });
    expect(item!.exportId).toBeTruthy();
    expect(item!.exportExpiresAt).toBeGreaterThan(Date.now());
    await pool.query("UPDATE exports SET expires_at = now() - interval '1 second' WHERE project_id = $1", [p]);
    expect(await (await handleListProjects(await as(a), { pool, secret: SECRET })).json()).toEqual([]);
  });
});
