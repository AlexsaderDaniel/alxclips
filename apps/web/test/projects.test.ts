import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { InvalidProjectError } from "@alx/project";
import example from "../../../packages/project/test/fixtures/exemplo-corte.v1.json";
import { handleDeleteProject, handleGetProject, handleListVersions, handleRenameProject, handleRestoreVersion, handleSaveProject, MAX_PROJECT_BYTES } from "../lib/project-routes";
import { listVersions, ProjectNotFoundError, RevisionConflictError, restoreVersion, saveProject } from "../lib/projects";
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

function docFor(projectId: string, over: (d: any) => void = () => undefined): any {
  const d = structuredClone(example) as any;
  d.id = projectId;
  over(d);
  return d;
}
async function seedProject(userId: string): Promise<{ id: string; doc: any }> {
  const id = randomUUID();
  const doc = docFor(id);
  await pool.query("INSERT INTO projects (id, user_id, title, schema_version, revision, doc) VALUES ($1,$2,'t','1.0.0',1,$3)", [id, userId, JSON.stringify(doc)]);
  return { id, doc };
}
const trimmed = (id: string, outMs: number) => docFor(id, (d) => (d.tracks[0].clips[0].outMs = outMs));

describe("saveProject", () => {
  it("grava, sobe a revisão e guarda a revisão dentro do documento", async () => {
    const u = await seedUser(pool);
    const p = await seedProject(u);
    expect(await saveProject(pool, u, p.id, trimmed(p.id, 30000), 1)).toEqual({ revision: 2 });
    const row = (await pool.query("SELECT revision, doc FROM projects WHERE id = $1", [p.id])).rows[0];
    expect(row.revision).toBe(2);
    expect(row.doc.revision).toBe(2);
    expect(row.doc.tracks[0].clips[0].outMs).toBe(30000);
  });

  it("duas abas salvando a mesma revisão: uma vence, a outra recebe conflito (item 4)", async () => {
    const u = await seedUser(pool);
    const p = await seedProject(u);
    const r = await Promise.allSettled([saveProject(pool, u, p.id, trimmed(p.id, 20000), 1), saveProject(pool, u, p.id, trimmed(p.id, 25000), 1)]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect((r.find((x) => x.status === "rejected") as PromiseRejectedResult).reason).toBeInstanceOf(RevisionConflictError);
    expect((await pool.query("SELECT revision FROM projects WHERE id = $1", [p.id])).rows[0].revision).toBe(2);
  });

  it("documento inválido não grava nada", async () => {
    const u = await seedUser(pool);
    const p = await seedProject(u);
    await expect(saveProject(pool, u, p.id, trimmed(p.id, 3200), 1)).rejects.toBeInstanceOf(InvalidProjectError);
    await expect(saveProject(pool, u, p.id, { lixo: true }, 1)).rejects.toBeInstanceOf(InvalidProjectError);
    expect((await pool.query("SELECT revision FROM projects WHERE id = $1", [p.id])).rows[0].revision).toBe(1);
  });

  it("documento com id de outro projeto é recusado", async () => {
    const u = await seedUser(pool);
    const p = await seedProject(u);
    await expect(saveProject(pool, u, p.id, docFor(randomUUID()), 1)).rejects.toBeInstanceOf(InvalidProjectError);
  });

  it("projeto de outro usuário (ou inexistente) => não encontrado, nada muda", async () => {
    const a = await seedUser(pool);
    const b = await seedUser(pool);
    const p = await seedProject(b);
    await expect(saveProject(pool, a, p.id, trimmed(p.id, 30000), 1)).rejects.toBeInstanceOf(ProjectNotFoundError);
    const ghost = randomUUID();
    await expect(saveProject(pool, a, ghost, docFor(ghost), 1)).rejects.toBeInstanceOf(ProjectNotFoundError);
    expect((await pool.query("SELECT revision FROM projects WHERE id = $1", [p.id])).rows[0].revision).toBe(1);
  });

  it("10 salvamentos seguidos geram no máximo 1 versão", async () => {
    const u = await seedUser(pool);
    const p = await seedProject(u);
    for (let i = 1; i <= 10; i++) await saveProject(pool, u, p.id, trimmed(p.id, 20000 + i), i);
    expect((await listVersions(pool, u, p.id)).length).toBeLessThanOrEqual(1);
  });
});

describe("versões", () => {
  it("restaurar devolve o documento antigo como revisão N+1, sem reescrever a história", async () => {
    const u = await seedUser(pool);
    const p = await seedProject(u);
    await pool.query(
      "INSERT INTO project_versions (project_id, revision, schema_version, doc, created_by_kind, created_at) VALUES ($1,1,'1.0.0',$2,'ai', now() - interval '1 hour')",
      [p.id, JSON.stringify(p.doc)],
    );
    await saveProject(pool, u, p.id, trimmed(p.id, 20000), 1);
    await saveProject(pool, u, p.id, trimmed(p.id, 21000), 2);
    const r = await restoreVersion(pool, u, p.id, 1);
    expect(r.revision).toBe(4);
    const row = (await pool.query("SELECT revision, doc FROM projects WHERE id = $1", [p.id])).rows[0];
    expect(row.doc.tracks[0].clips[0].outMs).toBe(41000);
    expect(row.doc.revision).toBe(4);
    const versions = await listVersions(pool, u, p.id);
    expect(versions.map((v) => v.revision)).toContain(4);
    expect(versions.find((v) => v.revision === 1)).toMatchObject({ revision: 1, createdByKind: "ai" });
  });

  it("restaurar versão inexistente ou de outro usuário => não encontrado", async () => {
    const a = await seedUser(pool);
    const b = await seedUser(pool);
    const p = await seedProject(b);
    await expect(restoreVersion(pool, a, p.id, 1)).rejects.toBeInstanceOf(ProjectNotFoundError);
    const mine = await seedProject(a);
    await expect(restoreVersion(pool, a, mine.id, 99)).rejects.toBeInstanceOf(ProjectNotFoundError);
    await expect(listVersions(pool, a, p.id)).rejects.toBeInstanceOf(ProjectNotFoundError);
  });
});

describe("rotas", () => {
  const d = () => ({ pool, secret: SECRET });
  async function as(userId: string, url: string, init: RequestInit = {}, headers: Record<string, string> = {}) {
    const c = await sealSession({ userId, role: "user" }, SECRET);
    return new Request(url, { ...init, headers: { cookie: `${SESSION_COOKIE}=${c}`, "content-type": "application/json", ...headers } });
  }

  it("PUT exige If-Match (428), grava (200), conflito (409), inválido (422), alheio (404)", async () => {
    const a = await seedUser(pool);
    const b = await seedUser(pool);
    const p = await seedProject(a);
    const body = (o: any) => ({ method: "PUT", body: JSON.stringify(o) });
    expect((await handleSaveProject(await as(a, "http://x/", body(trimmed(p.id, 30000))), p.id, d())).status).toBe(428);
    const ok = await handleSaveProject(await as(a, "http://x/", body(trimmed(p.id, 30000)), { "if-match": "1" }), p.id, d());
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ revision: 2 });
    expect((await handleSaveProject(await as(a, "http://x/", body(trimmed(p.id, 31000)), { "if-match": "1" }), p.id, d())).status).toBe(409);
    expect((await handleSaveProject(await as(a, "http://x/", body(trimmed(p.id, 3200)), { "if-match": "2" }), p.id, d())).status).toBe(422);
    expect((await handleSaveProject(await as(b, "http://x/", body(trimmed(p.id, 30000)), { "if-match": "2" }), p.id, d())).status).toBe(404);
    expect((await handleSaveProject(new Request("http://x/", body({})), p.id, d())).status).toBe(401);
  });

  it("PUT com corpo acima do teto => 413 sem validar nem gravar; clipes inválidos de menos => 422 com poucos erros", async () => {
    const a = await seedUser(pool);
    const p = await seedProject(a);
    const put = async (body: string) => handleSaveProject(await as(a, "http://x/", { method: "PUT", body }, { "if-match": "1" }), p.id, d());
    expect((await put(JSON.stringify(docFor(p.id, (x) => (x.ext = { pad: "x".repeat(MAX_PROJECT_BYTES) }))))).status).toBe(413);
    expect((await pool.query("SELECT revision FROM projects WHERE id = $1", [p.id])).rows[0].revision).toBe(1);
    // abaixo do teto, mas cheio de clipes inválidos: 422 com poucos erros
    const res = await put(JSON.stringify(docFor(p.id, (x) => (x.tracks[0].clips = Array.from({ length: 5000 }, () => ({}))))));
    expect(res.status).toBe(422);
    expect(((await res.json()) as { details: unknown[] }).details.length).toBeLessThanOrEqual(50);
  });

  it("GET devolve documento e revisão só ao dono; versões e restauração também", async () => {
    const a = await seedUser(pool);
    const b = await seedUser(pool);
    const p = await seedProject(a);
    await pool.query("INSERT INTO project_versions (project_id, revision, schema_version, doc, created_by_kind) VALUES ($1,1,'1.0.0',$2,'ai')", [p.id, JSON.stringify(p.doc)]);
    const got = await handleGetProject(await as(a, "http://x/"), p.id, d());
    expect(((await got.json()) as { revision: number }).revision).toBe(1);
    expect((await handleGetProject(await as(b, "http://x/"), p.id, d())).status).toBe(404);
    const vs = await handleListVersions(await as(a, "http://x/"), p.id, d());
    expect(((await vs.json()) as unknown[]).length).toBe(1);
    expect((await handleListVersions(await as(b, "http://x/"), p.id, d())).status).toBe(404);
    expect((await handleRestoreVersion(await as(b, "http://x/", { method: "POST" }), p.id, "1", d())).status).toBe(404);
    const r = await handleRestoreVersion(await as(a, "http://x/", { method: "POST" }), p.id, "1", d());
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ revision: 2 });
    expect((await handleRestoreVersion(await as(a, "http://x/", { method: "POST" }), p.id, "abc", d())).status).toBe(404);
  });
});

describe("renomear projeto", () => {
  const req = async (u: string, body: unknown) => {
    const c = await sealSession({ userId: u, role: "user" }, SECRET);
    return new Request("http://x/", { method: "PATCH", headers: { cookie: `${SESSION_COOKIE}=${c}`, "content-type": "application/json" }, body: JSON.stringify(body) });
  };

  it("troca o título (sem espaços nas pontas) sem mexer no documento", async () => {
    const u = await seedUser(pool);
    const p = await seedProject(u);
    const res = await handleRenameProject(await req(u, { title: "  Clutch final  " }), p.id, { pool, secret: SECRET });
    expect(res.status).toBe(200);
    const row = (await pool.query("SELECT title, revision FROM projects WHERE id = $1", [p.id])).rows[0];
    expect(row).toEqual({ title: "Clutch final", revision: 1 });
  });

  it("título vazio ou enorme => 422; projeto de outro usuário => 404; sem sessão => 401", async () => {
    const u = await seedUser(pool);
    const o = await seedUser(pool);
    const p = await seedProject(u);
    expect((await handleRenameProject(await req(u, { title: "   " }), p.id, { pool, secret: SECRET })).status).toBe(422);
    expect((await handleRenameProject(await req(u, { title: "x".repeat(121) }), p.id, { pool, secret: SECRET })).status).toBe(422);
    expect((await handleRenameProject(await req(o, { title: "ok" }), p.id, { pool, secret: SECRET })).status).toBe(404);
    expect((await handleRenameProject(new Request("http://x/", { method: "PATCH", body: "{}" }), p.id, { pool, secret: SECRET })).status).toBe(401);
  });
});

describe("excluir projeto", () => {
  const del = async (u: string | null, id: string) => {
    const headers: Record<string, string> = {};
    if (u) headers.cookie = `${SESSION_COOKIE}=${await sealSession({ userId: u, role: "user" }, SECRET)}`;
    return handleDeleteProject(new Request("http://x/", { method: "DELETE", headers }), id, { pool, secret: SECRET });
  };
  const withAsset = async (u: string, projectId: string) =>
    (await pool.query("INSERT INTO assets (project_id, user_id, kind, origin, storage_key) VALUES ($1,$2,'video','live_buffer',$3) RETURNING id", [projectId, u, `cuts/${randomUUID()}.mp4`])).rows[0].id as string;

  it("projeto criado em branco (sem corte): some da lista (deleted_at) e os arquivos enviados passam a expirar na hora, para o faxineiro apagar", async () => {
    const u = await seedUser(pool);
    const p = await seedProject(u);
    const a = await withAsset(u, p.id);
    expect((await del(u, p.id)).status).toBe(200);
    expect((await pool.query("SELECT deleted_at FROM projects WHERE id = $1", [p.id])).rows[0].deleted_at).not.toBeNull();
    const exp = (await pool.query("SELECT expires_at <= now() AS gone FROM assets WHERE id = $1", [a])).rows[0];
    expect(exp.gone).toBe(true);
    const got = await handleGetProject(new Request("http://x/", { headers: { cookie: `${SESSION_COOKIE}=${await sealSession({ userId: u, role: "user" }, SECRET)}` } }), p.id, { pool, secret: SECRET });
    expect(got.status).toBe(404);
  });

  it("projeto que veio de um corte só sai da lista de Projetos: o corte, o vídeo e o projeto continuam (dá para abrir de novo pelo Cortes)", async () => {
    const u = await seedUser(pool);
    const prof = (await pool.query("INSERT INTO cut_profiles (user_id, name) VALUES ($1,'p') RETURNING id", [u])).rows[0].id;
    const mon = (await pool.query("INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status) VALUES ($1,'c1','canal','buffer',$2,'stopped') RETURNING id", [u, prof])).rows[0].id;
    const m = (await pool.query("INSERT INTO moments (monitor_id, start_ts, end_ts, peak_ts, score, reason, source, state) VALUES ($1, now(), now() + interval '30 seconds', now(), 0.8, 'hype', 'buffer', 'approved') RETURNING id", [mon])).rows[0].id;
    const p = await seedProject(u);
    await pool.query("UPDATE projects SET moment_id = $2, revision = 4 WHERE id = $1", [p.id, m]);
    const a = await withAsset(u, p.id);
    expect((await del(u, p.id)).status).toBe(200);
    const row = (await pool.query("SELECT deleted_at, shelved_at FROM projects WHERE id = $1", [p.id])).rows[0];
    expect(row.deleted_at).toBeNull();
    expect(row.shelved_at).not.toBeNull();
    expect((await pool.query("SELECT deleted_at FROM moments WHERE id = $1", [m])).rows[0].deleted_at).toBeNull();
    expect((await pool.query("SELECT deleted_at, expires_at FROM assets WHERE id = $1", [a])).rows[0]).toEqual({ deleted_at: null, expires_at: null });
    const c = await sealSession({ userId: u, role: "user" }, SECRET);
    expect((await handleGetProject(new Request("http://x/", { headers: { cookie: `${SESSION_COOKIE}=${c}` } }), p.id, { pool, secret: SECRET })).status).toBe(200);
  });

  it("editar de novo (salvar) traz o projeto de volta à lista", async () => {
    const u = await seedUser(pool);
    const p = await seedProject(u);
    await pool.query("UPDATE projects SET shelved_at = now() WHERE id = $1", [p.id]);
    await saveProject(pool, u, p.id, trimmed(p.id, 30000), 1);
    expect((await pool.query("SELECT shelved_at FROM projects WHERE id = $1", [p.id])).rows[0].shelved_at).toBeNull();
  });

  it("salvar pelo editor marca o projeto como editado (edited_at), o que o faz entrar em Projetos", async () => {
    const u = await seedUser(pool);
    const p = await seedProject(u);
    expect((await pool.query("SELECT edited_at FROM projects WHERE id = $1", [p.id])).rows[0].edited_at).toBeNull();
    await saveProject(pool, u, p.id, trimmed(p.id, 30000), 1);
    expect((await pool.query("SELECT edited_at FROM projects WHERE id = $1", [p.id])).rows[0].edited_at).not.toBeNull();
  });

  it("projeto de outro usuário, já excluído, id inválido => 404 sem mexer em nada; sem sessão => 401", async () => {
    const u = await seedUser(pool);
    const o = await seedUser(pool);
    const p = await seedProject(u);
    expect((await del(o, p.id)).status).toBe(404);
    expect((await pool.query("SELECT deleted_at FROM projects WHERE id = $1", [p.id])).rows[0].deleted_at).toBeNull();
    expect((await del(null, p.id)).status).toBe(401);
    expect((await del(u, "nao-e-uuid")).status).toBe(404);
    expect((await del(u, p.id)).status).toBe(200);
    expect((await del(u, p.id)).status).toBe(404);
  });
});
