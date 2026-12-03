import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { MemoryS3, proxyKey, thumbKey } from "@alx/storage";
import { validateProject } from "@alx/project";
import example from "../../../packages/project/test/fixtures/exemplo-corte.v1.json";
import { handleListProjects } from "../lib/account";
import { handleJoinCuts } from "../lib/join-cuts";
import { handleDeleteMoment } from "../lib/moments";
import { sealSession, SESSION_COOKIE } from "../lib/session";

const SECRET = "s".repeat(40);
const GB = 1024 ** 3;
let pool: Pool;
let s3 = new MemoryS3();
beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
});
afterAll(async () => {
  await pool.end();
});
beforeEach(async () => {
  await pool.query("TRUNCATE users CASCADE");
  s3 = new MemoryS3();
});

const d = () => ({ pool, secret: SECRET, s3, adjustMarginMs: 5000 });
async function as(userId: string, body?: unknown, method = "POST") {
  const c = await sealSession({ userId, role: "user" }, SECRET);
  return new Request("http://x/", { method, body: body === undefined ? undefined : JSON.stringify(body), headers: { cookie: `${SESSION_COOKIE}=${c}`, "content-type": "application/json" } });
}

/** Corte do exemplo: clipe de 3200 a 41000 num arquivo de 44 s, vertical, com uma legenda. */
async function seedCut(userId: string, o: { state?: string; bytes?: number; camera?: boolean; channel?: string } = {}) {
  const prof = (await pool.query("INSERT INTO cut_profiles (user_id, name) VALUES ($1,'p') RETURNING id", [userId])).rows[0].id;
  const monitorId = (
    await pool.query(
      `INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status) VALUES ($1,$2,$3,'buffer',$4,'stopped') RETURNING id`,
      [userId, `c${randomUUID().slice(0, 6)}`, o.channel ?? "canal", prof],
    )
  ).rows[0].id;
  const momentId = (
    await pool.query(
      `INSERT INTO moments (monitor_id, start_ts, end_ts, peak_ts, score, reason, source, state)
       VALUES ($1, now(), now() + interval '20 s', now() + interval '10 s', 0.7, 'chat_spike', 'buffer', $2) RETURNING id`,
      [monitorId, o.state ?? "pending"],
    )
  ).rows[0].id;
  const assetId = randomUUID();
  const projectId = randomUUID();
  const doc: any = structuredClone(example);
  doc.id = projectId;
  doc.assets[0].id = assetId;
  doc.assets[0].storageKey = `cuts/${userId}/${assetId}.mp4`;
  doc.tracks[0].clips[0].assetId = assetId;
  if (o.camera) {
    const main = doc.tracks[0].clips[0];
    main.transform = { fit: "cover", crop: { x: 0.2, y: 0, w: 0.5, h: 1 }, frame: { x: 0, y: 0.3, w: 1, h: 0.7 } };
    doc.tracks.splice(1, 0, {
      id: "t_camera", kind: "video", name: "Câmera", muted: true, locked: false,
      clips: [{ ...main, id: "cam_c_main", transform: { fit: "cover", crop: { x: 0, y: 0, w: 0.25, h: 0.25 }, frame: { x: 0, y: 0, w: 1, h: 0.3 } } }],
    });
  }
  await s3.put(doc.assets[0].storageKey, `video ${assetId}`);
  await s3.put(proxyKey(assetId), `leve ${assetId}`);
  await s3.put(thumbKey(assetId), `foto ${assetId}`);
  await pool.query(
    "INSERT INTO assets (id, user_id, kind, origin, storage_key, size_bytes, duration_ms, expires_at) VALUES ($1,$2,'video','live_buffer',$3,$4,44000, now() + interval '48 hours')",
    [assetId, userId, doc.assets[0].storageKey, o.bytes ?? 1000],
  );
  await pool.query("INSERT INTO projects (id, user_id, moment_id, title, schema_version, revision, doc) VALUES ($1,$2,$3,'t','1.0.0',1,$4)", [projectId, userId, momentId, JSON.stringify(doc)]);
  await pool.query("UPDATE assets SET project_id = $2 WHERE id = $1", [assetId, projectId]);
  return { momentId, assetId, projectId };
}

const join = async (userId: string, body: unknown) => {
  const r = await handleJoinCuts(await as(userId, body), d());
  return { status: r.status, body: (await r.json()) as any };
};
const count = async (sql: string) => (await pool.query(`SELECT count(*)::int n FROM ${sql}`)).rows[0].n;

describe("juntar cortes", () => {
  it("cria um projeto com os cortes em sequência, na ordem marcada, com cópias que valem 7 dias", async () => {
    const a = await seedUser(pool);
    const um = await seedCut(a);
    const dois = await seedCut(a, { camera: true });
    const r = await join(a, { ids: [dois.momentId, um.momentId], aspect: "9:16" });
    expect(r.status, JSON.stringify(r.body)).toBe(201);

    const p = (await pool.query("SELECT * FROM projects WHERE id = $1", [r.body.projectId])).rows[0];
    expect(p).toMatchObject({ user_id: a, moment_id: null, title: "Montagem de 2 cortes" });
    const doc = p.doc;
    expect(validateProject(doc).ok).toBe(true);
    expect(doc.tracks.map((t: any) => t.id)).toEqual(["t_video", "t_camera"]); // a legenda não vai junto
    expect(doc.tracks[0].clips.map((c: any) => [c.startMs, c.inMs, c.outMs])).toEqual([[0, 3200, 41000], [37800, 3200, 41000]]);
    // o primeiro marcado tem câmera: ela fica alinhada com ele
    expect(doc.tracks[1].clips.map((c: any) => [c.startMs, c.assetId])).toEqual([[0, doc.tracks[0].clips[0].assetId]]);
    expect(doc.tracks[0].clips[0].transform.frame.y).toBe(0.3);

    // arquivos próprios, com a cópia leve e a miniatura
    const [x, y] = doc.assets;
    expect([x.id, y.id]).not.toContain(um.assetId);
    expect((await s3.get(x.storageKey)).toString()).toBe(`video ${dois.assetId}`);
    expect((await s3.get(y.storageKey)).toString()).toBe(`video ${um.assetId}`);
    expect((await s3.get(proxyKey(x.id))).toString()).toBe(`leve ${dois.assetId}`);
    expect((await s3.get(thumbKey(y.id))).toString()).toBe(`foto ${um.assetId}`);
    const rows = (await pool.query("SELECT size_bytes::int b, round(extract(epoch FROM expires_at - now()) / 86400)::int dias FROM assets WHERE project_id = $1", [p.id])).rows;
    expect(rows).toEqual([{ b: 1000, dias: 7 }, { b: 1000, dias: 7 }]);
    expect(await count(`project_versions WHERE project_id = '${p.id}'`)).toBe(1);

    // os marcados passam a aprovados; os projetos originais não mudam
    expect(await count("moments WHERE state = 'approved'")).toBe(2);
    expect(await count("moment_feedback WHERE decision = 'approved'")).toBe(2);
    expect(await count("projects WHERE moment_id IS NOT NULL AND revision = 1")).toBe(2);

    // excluir o corte original não estraga a montagem
    await handleDeleteMoment(await as(a, undefined, "DELETE"), um.momentId, d());
    expect(await count(`assets WHERE project_id = '${p.id}' AND expires_at > now() + interval '6 days'`)).toBe(2);

    // aparece em Projetos com a duração do vídeo inteiro e o prazo
    const list = (await (await handleListProjects(await as(a, undefined, "GET"), d())).json()) as any[];
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: p.id, hasClip: false, durationMs: 75600, expired: false });
    expect(list[0].cutExpiresAt).toBeGreaterThan(Date.now() + 6 * 86_400_000);
  });

  it("no outro formato, reenquadra cada corte e tira a câmera", async () => {
    const a = await seedUser(pool);
    const r = await join(a, { ids: [(await seedCut(a, { camera: true })).momentId, (await seedCut(a)).momentId], aspect: "16:9" });
    const doc = (await pool.query("SELECT doc FROM projects WHERE id = $1", [r.body.projectId])).rows[0].doc;
    expect(doc.format).toMatchObject({ aspect: "16:9", width: 1920, height: 1080 });
    expect(doc.tracks.map((t: any) => t.id)).toEqual(["t_video"]);
    expect(doc.tracks[0].clips.map((c: any) => c.transform.crop)).toEqual([{ x: 0, y: 0, w: 1, h: 1 }, { x: 0, y: 0, w: 1, h: 1 }]);
    expect(validateProject(doc).ok).toBe(true);
  });

  it("recusa pedidos inválidos sem criar nada", async () => {
    const a = await seedUser(pool);
    const b = await seedUser(pool);
    const um = await seedCut(a);
    const dois = await seedCut(a);
    const alheio = await seedCut(b);
    const descartado = await seedCut(a, { state: "discarded" });
    const apagado = await seedCut(a);
    await pool.query("UPDATE assets SET deleted_at = now() WHERE id = $1", [apagado.assetId]);
    const muitos = Array.from({ length: 11 }, () => randomUUID());
    for (const body of [{}, { ids: [um.momentId], aspect: "9:16" }, { ids: [um.momentId, um.momentId], aspect: "9:16" }, { ids: muitos, aspect: "9:16" }, { ids: [um.momentId, "x"], aspect: "9:16" }, { ids: [um.momentId, dois.momentId], aspect: "1:1" }]) {
      expect((await join(a, body)).status, JSON.stringify(body)).toBe(422);
    }
    expect((await join(a, { ids: [um.momentId, alheio.momentId], aspect: "9:16" })).status).toBe(404);
    for (const outro of [descartado, apagado]) expect((await join(a, { ids: [um.momentId, outro.momentId], aspect: "9:16" })).status).toBe(410);
    expect(await count("projects WHERE moment_id IS NULL")).toBe(0);
    expect(await count("moments WHERE state = 'approved'")).toBe(0);
  });

  it("não copia sem espaço no plano nem com o plano encerrado", async () => {
    const a = await seedUser(pool);
    await pool.query("UPDATE users SET plan_id = 'teste', plan_started_at = now(), plan_ends_at = now() + interval '7 days' WHERE id = $1", [a]);
    const gb = (await pool.query("SELECT storage_gb FROM plans WHERE id = 'teste'")).rows[0].storage_gb;
    const ids = [(await seedCut(a, { bytes: Math.floor((gb * GB) / 3) })).momentId, (await seedCut(a, { bytes: Math.floor((gb * GB) / 3) })).momentId];
    const cheio = await join(a, { ids, aspect: "9:16" });
    expect(cheio.status).toBe(409);
    expect(cheio.body.error).toMatch(/espaço/);
    await pool.query("UPDATE assets SET size_bytes = 1");
    await pool.query("UPDATE users SET plan_ends_at = now() - interval '1 second' WHERE id = $1", [a]);
    expect((await join(a, { ids, aspect: "9:16" })).status).toBe(403);
    expect(await count("projects WHERE moment_id IS NULL")).toBe(0);
  });

  it("pedidos simultâneos para os mesmos cortes não passam do espaço do plano", async () => {
    const a = await seedUser(pool);
    await pool.query("UPDATE users SET plan_id = 'teste', plan_started_at = now(), plan_ends_at = now() + interval '7 days' WHERE id = $1", [a]);
    const gb = (await pool.query("SELECT storage_gb FROM plans WHERE id = 'teste'")).rows[0].storage_gb;
    // os dois cortes ocupam 40% do espaço e cada montagem copia mais 40%: uma cabe, duas não
    const bytes = Math.floor((gb * GB) / 5);
    const ids = [(await seedCut(a, { bytes })).momentId, (await seedCut(a, { bytes })).momentId];
    const antes = s3.keys().length;
    // cópias lentas: todos os pedidos passam pela conferência antecipada antes de algum gravar
    const put = s3.put.bind(s3);
    s3.put = async (key, body) => {
      await new Promise((r) => setTimeout(r, 25));
      await put(key, body);
    };
    const rs = await Promise.all([1, 2, 3].map(() => join(a, { ids, aspect: "9:16" })));
    expect(rs.map((r) => r.status).sort()).toEqual([201, 409, 409]);
    expect(rs.filter((r) => r.status === 409).every((r) => /espaço/.test(r.body.error))).toBe(true);
    expect(await count("projects WHERE moment_id IS NULL")).toBe(1);
    expect(await count("assets WHERE project_id IN (SELECT id FROM projects WHERE moment_id IS NULL)")).toBe(2);
    // as cópias dos pedidos barrados saem do armazenamento: ficam só as do que foi gravado (vídeo, cópia leve e miniatura de cada corte)
    expect(s3.keys()).toHaveLength(antes + 6);
  });
});
