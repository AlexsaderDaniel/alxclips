import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { grant } from "@alx/credits";
import { runExportJob } from "@alx/exports";
import { MemoryS3 } from "@alx/storage";
import example from "../../../packages/project/test/fixtures/exemplo-corte.v1.json";
import { handleCreateExport, handleExportDownload, handleExportStatus } from "../lib/export-routes";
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

const s3 = new MemoryS3();
const queued: string[] = [];
const d = () => ({ pool, s3, secret: SECRET, enqueue: async (id: string) => void queued.push(id) });
async function as(userId: string, init: RequestInit = {}) {
  const c = await sealSession({ userId, role: "user" }, SECRET);
  return new Request("http://x/", { ...init, headers: { cookie: `${SESSION_COOKIE}=${c}`, "content-type": "application/json" } });
}
const post = (body: unknown) => ({ method: "POST", body: JSON.stringify(body) });

async function seed(credits = 50) {
  const userId = await seedUser(pool);
  if (credits) await grant(pool, userId, credits, "admin_grant", `g:${userId}`);
  const projectId = randomUUID();
  const assetId = randomUUID();
  const key = `cuts/${userId}/${assetId}.mp4`;
  await s3.put(key, "x");
  await pool.query("INSERT INTO assets (id, user_id, kind, origin, storage_key) VALUES ($1,$2,'video','live_buffer',$3)", [assetId, userId, key]);
  const doc = structuredClone(example) as any;
  doc.id = projectId;
  doc.assets[0] = { ...doc.assets[0], id: assetId, storageKey: key };
  doc.tracks[0].clips[0].assetId = assetId;
  await pool.query("INSERT INTO projects (id, user_id, title, schema_version, revision, doc) VALUES ($1,$2,'t','1.0.0',1,$3)", [projectId, userId, JSON.stringify(doc)]);
  return { userId, projectId };
}

describe("rotas de exportação", () => {
  it("POST cria (202) com estimativa; repetir devolve o mesmo (200) e cobra uma vez", async () => {
    const { userId, projectId } = await seed();
    const a = await handleCreateExport(await as(userId, post({ aspect: "9:16" })), projectId, d());
    expect(a.status).toBe(202);
    const body = (await a.json()) as { exportId: string; estimateCredits: number };
    expect(body.estimateCredits).toBe(4);
    const b = await handleCreateExport(await as(userId, post({ aspect: "9:16" })), projectId, d());
    expect(b.status).toBe(200);
    expect(((await b.json()) as { exportId: string }).exportId).toBe(body.exportId);
    expect((await pool.query("SELECT sum(delta)::int s FROM credit_ledger WHERE user_id = $1", [userId])).rows[0].s).toBe(46);
  });

  it("sem saldo => 402 e nenhum job; formato inválido => 422; sem sessão => 401; alheio => 404", async () => {
    const poor = await seed(0);
    expect((await handleCreateExport(await as(poor.userId, post({ aspect: "9:16" })), poor.projectId, d())).status).toBe(402);
    expect((await pool.query("SELECT count(*)::int n FROM jobs WHERE user_id = $1", [poor.userId])).rows[0].n).toBe(0);
    const rich = await seed();
    expect((await handleCreateExport(await as(rich.userId, post({ aspect: "4:3" })), rich.projectId, d())).status).toBe(422);
    expect((await handleCreateExport(new Request("http://x/", post({ aspect: "9:16" })), rich.projectId, d())).status).toBe(401);
    expect((await handleCreateExport(await as(poor.userId, post({ aspect: "9:16" })), rich.projectId, d())).status).toBe(404);
    expect((await handleCreateExport(await as(rich.userId, post({ aspect: "9:16" })), "xx", d())).status).toBe(404);
  });

  it("a qualidade é opcional, só aceita as conhecidas (422) e vai para o job", async () => {
    const { userId, projectId } = await seed();
    expect((await handleCreateExport(await as(userId, post({ aspect: "9:16", quality: "ultra" })), projectId, d())).status).toBe(422);
    expect((await pool.query("SELECT count(*)::int n FROM jobs WHERE user_id = $1", [userId])).rows[0].n).toBe(0);
    const ok = await handleCreateExport(await as(userId, post({ aspect: "9:16", quality: "alta" })), projectId, d());
    expect(ok.status).toBe(202);
    expect((await pool.query("SELECT payload->>'quality' q FROM jobs WHERE user_id = $1", [userId])).rows[0].q).toBe("alta");
  });

  it("aceita as proporções de feed (1:1 e 4:5) quando o projeto está nelas", async () => {
    const { userId, projectId } = await seed();
    await pool.query("UPDATE projects SET doc = jsonb_set(doc, '{format}', '{\"aspect\":\"4:5\",\"width\":1080,\"height\":1350,\"fps\":30}') WHERE id = $1", [projectId]);
    expect((await handleCreateExport(await as(userId, post({ aspect: "4:5" })), projectId, d())).status).toBe(202);
    expect((await handleCreateExport(await as(userId, post({ aspect: "1:1" })), projectId, d())).status).toBe(422);
  });

  it("projeto inválido => 422 e nada é cobrado", async () => {
    const { userId, projectId } = await seed();
    await pool.query("UPDATE projects SET doc = jsonb_set(doc, '{tracks,0,clips,0,outMs}', '3200') WHERE id = $1", [projectId]);
    expect((await handleCreateExport(await as(userId, post({ aspect: "9:16" })), projectId, d())).status).toBe(422);
    expect((await pool.query("SELECT sum(delta)::int s FROM credit_ledger WHERE user_id = $1", [userId])).rows[0].s).toBe(50);
  });

  it("estado e download: do dono; link de outro usuário => 404; antes de pronto => 409; depois => 302 ao link assinado", async () => {
    const a = await seed();
    const b = await seed();
    const created = await handleCreateExport(await as(a.userId, post({ aspect: "9:16" })), a.projectId, d());
    const { exportId } = (await created.json()) as { exportId: string };
    expect(((await (await handleExportStatus(await as(a.userId), exportId, d())).json()) as { state: string }).state).toBe("queued");
    expect((await handleExportStatus(await as(b.userId), exportId, d())).status).toBe(404);
    expect((await handleExportDownload(await as(a.userId), exportId, d())).status).toBe(409);
    await runExportJob({ pool, s3, now: Date.now, render: async (_d, _r, out) => (await writeFile(out, "mp4"), { durationMs: 1 }) }, exportId);
    const dl = await handleExportDownload(await as(a.userId), exportId, d());
    expect(dl.status).toBe(302);
    expect(dl.headers.get("location")).toBe(`memory://exports/${exportId}.mp4?ttl=600`);
    expect((await handleExportDownload(await as(b.userId), exportId, d())).status).toBe(404);
  });
});
