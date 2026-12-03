import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import pg from "pg";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { checkPaused, creditsFor, getBalance, grant, setPlan } from "@alx/credits";
import type { Project } from "@alx/project";
import { MemoryS3 } from "@alx/storage";
import example from "../../project/test/fixtures/exemplo-corte.v1.json";
import { createExport, exportDownload, exportStatus, finalizeExportFailure, runExportJob, type WorkerDeps } from "../src/index";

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
  await pool.query("TRUNCATE cost_events");
});

type Env = { userId: string; projectId: string; assetId: string; s3: MemoryS3; enqueued: string[]; deps: ReturnType<typeof mk> };
const mk = (s3: MemoryS3, enqueued: string[], over: { checkPaused?: () => Promise<{ paused: boolean }> } = {}) => ({
  pool, s3, enqueue: async (id: string) => void enqueued.push(id), ...over,
});

async function seed(credits = 100): Promise<Env> {
  const userId = await seedUser(pool);
  if (credits) await grant(pool, userId, credits, "admin_grant", `g:${userId}`);
  const projectId = randomUUID();
  const assetId = randomUUID();
  const s3 = new MemoryS3();
  const key = `cuts/${userId}/${assetId}.mp4`;
  await s3.put(key, "bytes-do-video");
  await pool.query("INSERT INTO assets (id, user_id, kind, origin, storage_key, duration_ms) VALUES ($1,$2,'video','live_buffer',$3,44000)", [assetId, userId, key]);
  const doc = structuredClone(example) as any;
  doc.id = projectId;
  doc.assets[0] = { ...doc.assets[0], id: assetId, storageKey: key };
  doc.tracks[0].clips[0].assetId = assetId;
  await pool.query("INSERT INTO projects (id, user_id, title, schema_version, revision, doc) VALUES ($1,$2,'t','1.0.0',1,$3)", [projectId, userId, JSON.stringify(doc)]);
  const enqueued: string[] = [];
  return { userId, projectId, assetId, s3, enqueued, deps: mk(s3, enqueued) };
}
const DURATION_S = (41000 - 3200) / 1000;

describe("createExport", () => {
  it("dois pedidos iguais em sequência rápida criam UM export e UM débito (item 2)", async () => {
    const e = await seed();
    const [a, b] = await Promise.all([createExport(e.deps, e.userId, e.projectId, "9:16"), createExport(e.deps, e.userId, e.projectId, "9:16")]);
    expect(a.ok && b.ok).toBe(true);
    if (!a.ok || !b.ok) return;
    expect(a.exportId).toBe(b.exportId);
    expect((await pool.query("SELECT count(*)::int n FROM exports")).rows[0].n).toBe(1);
    expect(await getBalance(pool, e.userId)).toBe(100 - creditsFor("render", { seconds: DURATION_S }));
    expect(e.enqueued).toEqual([a.exportId]);
  });

  // pool pequeno de propósito: se o pedido pedir uma 2ª conexão enquanto segura a da trava, o teste trava (vence o prazo)
  const smallPool = (max: number) => new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL ?? "postgres://postgres:dev@localhost:5433/alx_test", max });
  const onSmall = (e: Env, small: Pool, over: Partial<ReturnType<typeof mk>> = {}) => ({ ...e.deps, ...over, pool: small, checkPaused: (o: { userId: string }, db: Parameters<typeof checkPaused>[0]) => checkPaused(db, o) });

  it("o pedido usa uma conexão só do começo ao fim: com pool de 1 conexão cobra, recusa por crédito e trata fila fora do ar", async () => {
    const small = smallPool(1);
    try {
      const ok = await seed();
      expect(await createExport(onSmall(ok, small), ok.userId, ok.projectId, "9:16")).toMatchObject({ ok: true, duplicate: false });
      const poor = await seed(0);
      expect(await createExport(onSmall(poor, small), poor.userId, poor.projectId, "9:16")).toMatchObject({ ok: false, error: "insufficient_credits" });
      expect((await pool.query("SELECT count(*)::int n FROM exports WHERE user_id = $1", [poor.userId])).rows[0].n).toBe(0);
      const down = await seed();
      const broken = onSmall(down, small, { enqueue: async () => { throw new Error("redis fora do ar"); } });
      expect(await createExport(broken, down.userId, down.projectId, "9:16")).toMatchObject({ ok: false, error: "queue_unavailable" });
      expect(await getBalance(pool, down.userId)).toBe(100);
    } finally {
      await small.end();
    }
  });

  it("mais pedidos iguais do que conexões no pool não travam: um export e uma cobrança só", async () => {
    const e = await seed();
    const small = smallPool(3);
    try {
      const rs = await Promise.all(Array.from({ length: 9 }, () => createExport(onSmall(e, small), e.userId, e.projectId, "9:16")));
      expect(rs.every((r) => r.ok)).toBe(true);
      expect(new Set(rs.map((r) => (r.ok ? r.exportId : ""))).size).toBe(1);
      expect((await pool.query("SELECT count(*)::int n FROM exports")).rows[0].n).toBe(1);
      expect(await getBalance(pool, e.userId)).toBe(100 - creditsFor("render", { seconds: DURATION_S }));
      expect(e.enqueued).toHaveLength(1);
    } finally {
      await small.end();
    }
  });

  it("estimativa = créditos pela duração e o job guarda a revisão pedida", async () => {
    const e = await seed();
    const r = await createExport(e.deps, e.userId, e.projectId, "9:16");
    if (!r.ok) throw new Error(r.error);
    expect(r.estimateCredits).toBe(4);
    const row = (await pool.query("SELECT e.project_revision, e.state, j.type, j.max_attempts, j.payload FROM exports e JOIN jobs j ON j.id = e.job_id WHERE e.id = $1", [r.exportId])).rows[0];
    expect(row).toMatchObject({ project_revision: 1, state: "queued", type: "render", max_attempts: 3 });
    expect(row.payload.doc.id).toBe(e.projectId);
  });

  it("exporta nas proporções de feed (1:1) e guarda a qualidade escolhida no job; sem qualidade, fica a equilibrada", async () => {
    const e = await seed();
    await pool.query("UPDATE projects SET doc = jsonb_set(doc, '{format}', '{\"aspect\":\"1:1\",\"width\":1080,\"height\":1080,\"fps\":30}') WHERE id = $1", [e.projectId]);
    const r = await createExport(e.deps, e.userId, e.projectId, "1:1", "alta");
    if (!r.ok) throw new Error(r.error);
    const row = (await pool.query("SELECT e.aspect, j.payload FROM exports e JOIN jobs j ON j.id = e.job_id WHERE e.id = $1", [r.exportId])).rows[0];
    expect(row.aspect).toBe("1:1");
    expect(row.payload.quality).toBe("alta");
    const e2 = await seed();
    const r2 = await createExport(e2.deps, e2.userId, e2.projectId, "9:16");
    if (!r2.ok) throw new Error(r2.error);
    expect((await pool.query("SELECT j.payload FROM exports e JOIN jobs j ON j.id = e.job_id WHERE e.id = $1", [r2.exportId])).rows[0].payload.quality).toBe("equilibrada");
  });

  it("sem saldo => insufficient_credits, nada criado, nada na fila", async () => {
    const e = await seed(0);
    expect(await createExport(e.deps, e.userId, e.projectId, "9:16")).toMatchObject({ ok: false, error: "insufficient_credits" });
    expect((await pool.query("SELECT count(*)::int n FROM exports")).rows[0].n).toBe(0);
    expect((await pool.query("SELECT count(*)::int n FROM jobs")).rows[0].n).toBe(0);
    expect(e.enqueued).toEqual([]);
  });

  it("projeto de outro usuário => not_found; usuário suspenso => suspended; pausa de custo => paused", async () => {
    const e = await seed();
    const other = await seedUser(pool);
    await grant(pool, other, 50, "admin_grant", `g:${other}`);
    expect(await createExport(e.deps, other, e.projectId, "9:16")).toMatchObject({ error: "not_found" });
    await pool.query("UPDATE users SET status = 'suspended' WHERE id = $1", [e.userId]);
    expect(await createExport(e.deps, e.userId, e.projectId, "9:16")).toMatchObject({ error: "suspended" });
    await pool.query("UPDATE users SET status = 'active', plan_id = 'teste', plan_started_at = NULL, plan_ends_at = now() WHERE id = $1", [e.userId]);
    expect(await createExport(e.deps, e.userId, e.projectId, "9:16")).toMatchObject({ error: "trial_not_started" });
    await pool.query("UPDATE users SET status = 'active' WHERE id = $1", [e.userId]);
    const paused = { ...e.deps, checkPaused: async () => ({ paused: true, reason: "limite" }) };
    expect(await createExport(paused, e.userId, e.projectId, "9:16")).toMatchObject({ error: "paused" });
    expect(await getBalance(pool, e.userId)).toBe(100);
  });

  it("projeto inválido => invalid; formato diferente do projeto => aspect_mismatch; sem clipes => empty", async () => {
    const e = await seed();
    await pool.query("UPDATE projects SET doc = jsonb_set(doc, '{tracks,0,clips,0,outMs}', '3200') WHERE id = $1", [e.projectId]);
    expect(await createExport(e.deps, e.userId, e.projectId, "9:16")).toMatchObject({ error: "invalid" });
    await pool.query("UPDATE projects SET doc = jsonb_set(doc, '{tracks,0,clips,0,outMs}', '41000') WHERE id = $1", [e.projectId]);
    expect(await createExport(e.deps, e.userId, e.projectId, "16:9")).toMatchObject({ error: "aspect_mismatch" });
    await pool.query("UPDATE projects SET doc = jsonb_set(jsonb_set(doc, '{tracks,0,clips}', '[]'), '{tracks,1,clips}', '[]') WHERE id = $1", [e.projectId]);
    expect(await createExport(e.deps, e.userId, e.projectId, "9:16")).toMatchObject({ error: "empty" });
    expect(await getBalance(pool, e.userId)).toBe(100);
  });

  it("projeto que aponta para o arquivo de outro usuário é recusado antes de cobrar", async () => {
    const e = await seed();
    const victim = await seedUser(pool);
    const stolen = `cuts/${victim}/${randomUUID()}.mp4`;
    await pool.query("INSERT INTO assets (user_id, kind, origin, storage_key) VALUES ($1,'video','live_buffer',$2)", [victim, stolen]);
    await pool.query("UPDATE projects SET doc = jsonb_set(doc, '{assets,0,storageKey}', to_jsonb($2::text)) WHERE id = $1", [e.projectId, stolen]);
    expect(await createExport(e.deps, e.userId, e.projectId, "9:16")).toMatchObject({ ok: false, error: "invalid" });
    expect(await getBalance(pool, e.userId)).toBe(100);
    expect(e.enqueued).toEqual([]);
  });

  it("falha ao enfileirar devolve os créditos e marca o export como falho", async () => {
    const e = await seed();
    const broken = { ...e.deps, enqueue: async () => { throw new Error("redis fora do ar"); } };
    expect(await createExport(broken, e.userId, e.projectId, "9:16")).toMatchObject({ ok: false, error: "queue_unavailable" });
    expect(await getBalance(pool, e.userId)).toBe(100);
    expect((await pool.query("SELECT state FROM exports")).rows[0].state).toBe("failed");
  });
});

describe("runExportJob", () => {
  it("repassa a qualidade do job ao render", async () => {
    const e = await seed();
    const r = await createExport(e.deps, e.userId, e.projectId, "9:16", "rapida");
    if (!r.ok) throw new Error(r.error);
    let seen: string | undefined;
    await runExportJob(worker(e, async (_doc, _resolve, out, o) => {
      seen = o?.quality;
      await writeFile(out, "mp4-falso");
      return { durationMs: 37800 };
    }), r.exportId);
    expect(seen).toBe("rapida");
  });

  const worker = (e: Env, render: WorkerDeps["render"]): WorkerDeps => ({ pool, s3: e.s3, now: Date.now, render });
  const okRender: WorkerDeps["render"] = async (_doc, _resolve, out) => {
    await writeFile(out, "mp4-falso");
    return { durationMs: 37800 };
  };

  async function pending(e: Env) {
    const r = await createExport(e.deps, e.userId, e.projectId, "9:16");
    if (!r.ok) throw new Error(r.error);
    return r.exportId;
  }

  it("sucesso: guarda o MP4, marca done e grava um custo da tentativa 1", async () => {
    const e = await seed();
    const id = await pending(e);
    await runExportJob(worker(e, okRender), id);
    const x = (await pool.query("SELECT state, storage_key, size_bytes FROM exports WHERE id = $1", [id])).rows[0];
    expect(x.state).toBe("done");
    expect(e.s3.has(x.storage_key)).toBe(true);
    expect(x.storage_key).toBe(`exports/${id}.mp4`);
    const jobId = (await pool.query("SELECT job_id FROM exports WHERE id = $1", [id])).rows[0].job_id;
    const costs = (await pool.query("SELECT idempotency_key, service FROM cost_events")).rows;
    expect(costs).toEqual([{ idempotency_key: `job:${jobId}:attempt:1`, service: "render_second" }]);
  });

  it("falha e repete: debita uma vez, um custo por tentativa, termina done", async () => {
    const e = await seed();
    const id = await pending(e);
    let n = 0;
    const flaky: WorkerDeps["render"] = async (...a) => {
      if (++n === 1) throw new Error("ffmpeg caiu");
      return okRender(...a);
    };
    await expect(runExportJob(worker(e, flaky), id)).rejects.toThrow(/ffmpeg caiu/);
    expect((await pool.query("SELECT state FROM exports WHERE id = $1", [id])).rows[0].state).not.toBe("failed");
    await runExportJob(worker(e, flaky), id);
    expect((await pool.query("SELECT state FROM exports WHERE id = $1", [id])).rows[0].state).toBe("done");
    expect((await pool.query("SELECT count(*)::int n FROM cost_events")).rows[0].n).toBe(2);
    expect(await getBalance(pool, e.userId)).toBe(100 - 4);
  });

  it("falha na última tentativa: export failed e créditos devolvidos uma vez", async () => {
    const e = await seed();
    const id = await pending(e);
    const bad: WorkerDeps["render"] = async () => {
      throw new Error("sempre falha");
    };
    for (let i = 0; i < 3; i++) await expect(runExportJob(worker(e, bad), id)).rejects.toThrow();
    expect((await pool.query("SELECT state FROM exports WHERE id = $1", [id])).rows[0].state).toBe("failed");
    expect(await getBalance(pool, e.userId)).toBe(100);
    await finalizeExportFailure(pool, id, "de novo");
    expect(await getBalance(pool, e.userId)).toBe(100);
    expect((await pool.query("SELECT count(*)::int n FROM cost_events")).rows[0].n).toBe(3);
  });

  it("renderiza exatamente a revisão pedida, mesmo se o projeto mudar depois (item 'revisão')", async () => {
    const e = await seed();
    const id = await pending(e);
    await pool.query("UPDATE projects SET revision = 2, doc = jsonb_set(doc, '{tracks,0,clips,0,outMs}', '20000') WHERE id = $1", [e.projectId]);
    let seenOut = 0;
    await runExportJob(worker(e, async (doc: Project, _r, out) => {
      seenOut = (doc.tracks[0]!.clips[0] as any).outMs;
      await writeFile(out, "x");
      return { durationMs: 1 };
    }), id);
    expect(seenOut).toBe(41000);
  });

  it("render recebe os arquivos baixados do S3 (resolve devolve um arquivo existente)", async () => {
    const e = await seed();
    const id = await pending(e);
    let content = "";
    await runExportJob(worker(e, async (doc: Project, resolve, out) => {
      const { readFile } = await import("node:fs/promises");
      content = await readFile(resolve(doc.assets[0]!.id), "utf8");
      await writeFile(out, "x");
      return { durationMs: 1 };
    }), id);
    expect(content).toBe("bytes-do-video");
  });

  it("reentrega depois de pronto não renderiza nem cobra de novo", async () => {
    const e = await seed();
    const id = await pending(e);
    await runExportJob(worker(e, okRender), id);
    let called = false;
    await runExportJob(worker(e, async (...a) => ((called = true), okRender(...a))), id);
    expect(called).toBe(false);
    expect((await pool.query("SELECT count(*)::int n FROM cost_events")).rows[0].n).toBe(1);
  });
});

describe("status e download", () => {
  it("o dono vê o estado e baixa por link de 10 min; outro usuário recebe nada; antes de pronto, not_ready", async () => {
    const e = await seed();
    const other = await seedUser(pool);
    const r = await createExport(e.deps, e.userId, e.projectId, "9:16");
    if (!r.ok) throw new Error(r.error);
    expect(await exportStatus(pool, e.userId, r.exportId)).toMatchObject({ state: "queued" });
    expect(await exportStatus(pool, other, r.exportId)).toBeNull();
    expect(await exportDownload(pool, e.s3, e.userId, r.exportId)).toEqual({ error: "not_ready" });
    await runExportJob({ pool, s3: e.s3, now: Date.now, render: async (_d, _r, out) => (await writeFile(out, "x"), { durationMs: 1 }) }, r.exportId);
    expect(await exportDownload(pool, e.s3, e.userId, r.exportId)).toEqual({ url: `memory://exports/${r.exportId}.mp4?ttl=600` });
    expect(await exportDownload(pool, e.s3, other, r.exportId)).toEqual({ error: "not_found" });
    expect(await exportDownload(pool, e.s3, e.userId, "nao-uuid")).toEqual({ error: "not_found" });
  });
});

describe("limites do plano na exportação", () => {
  const fps = (projectId: string, value: number) => pool.query("UPDATE projects SET doc = jsonb_set(doc, '{format,fps}', to_jsonb($2::int)) WHERE id = $1", [projectId, value]);

  it("Starter não exporta a 60 fps; a 30 fps paga o preço normal", async () => {
    const e = await seed(0);
    await setPlan(pool, e.userId, "starter");
    await fps(e.projectId, 60);
    expect(await createExport(e.deps, e.userId, e.projectId, "9:16")).toMatchObject({ ok: false, error: "plan_format" });
    await fps(e.projectId, 30);
    expect(await createExport(e.deps, e.userId, e.projectId, "9:16")).toMatchObject({ ok: true, estimateCredits: 4 });
    expect(await getBalance(pool, e.userId)).toBe(206);
  });

  it("Pro exporta a 60 fps pagando o dobro; conta antiga paga o de sempre", async () => {
    const pro = await seed(0);
    await setPlan(pool, pro.userId, "pro");
    await fps(pro.projectId, 60);
    expect(await createExport(pro.deps, pro.userId, pro.projectId, "9:16")).toMatchObject({ ok: true, estimateCredits: 8 });
    const old = await seed();
    await fps(old.projectId, 60);
    expect(await createExport(old.deps, old.userId, old.projectId, "9:16")).toMatchObject({ ok: true, estimateCredits: 4 });
  });

  it("plano encerrado ou armazenamento cheio não exporta e não cobra", async () => {
    const e = await seed();
    await pool.query("UPDATE users SET plan_id = 'starter', plan_started_at = now() - interval '40 days', plan_ends_at = now() - interval '1 day' WHERE id = $1", [e.userId]);
    expect(await createExport(e.deps, e.userId, e.projectId, "9:16")).toMatchObject({ ok: false, error: "plan_ended" });
    await pool.query("UPDATE users SET plan_ends_at = NULL WHERE id = $1", [e.userId]);
    await pool.query("UPDATE assets SET size_bytes = $2 WHERE user_id = $1", [e.userId, 4 * 1024 ** 3]);
    expect(await createExport(e.deps, e.userId, e.projectId, "9:16")).toMatchObject({ ok: false, error: "storage_full" });
    expect(await getBalance(pool, e.userId)).toBe(100);
  });
});

describe("prazo do vídeo exportado", () => {
  it("fica 7 dias; vencido, não baixa e dá para exportar de novo", async () => {
    const e = await seed();
    const r = await createExport(e.deps, e.userId, e.projectId, "9:16");
    if (!r.ok) throw new Error(r.error);
    await runExportJob({ pool, s3: e.s3, now: Date.now, render: async (_d: unknown, _f: unknown, out: string) => (await writeFile(out, "mp4"), { durationMs: 1 }) } as unknown as WorkerDeps, r.exportId);
    const dias = (await pool.query("SELECT round(extract(epoch FROM (expires_at - now())) / 86400, 2)::float AS d FROM exports WHERE id = $1", [r.exportId])).rows[0].d;
    expect(dias).toBe(7);
    await pool.query("UPDATE exports SET expires_at = now() - interval '1 second' WHERE id = $1", [r.exportId]);
    expect(await exportDownload(pool, e.s3, e.userId, r.exportId)).toEqual({ error: "expired" });
    const again = await createExport(e.deps, e.userId, e.projectId, "9:16");
    expect(again.ok && !again.duplicate).toBe(true);
  });
});
