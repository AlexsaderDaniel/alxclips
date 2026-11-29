import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { MemoryS3, proxyKey, thumbKey } from "@alx/storage";
import example from "../../../packages/project/test/fixtures/exemplo-corte.v1.json";
import { validateProject } from "@alx/project";
import { handleFraming, handleAdjust, handleApprove,handleAssetFile, handleAssetThumb, handleDeleteMoment, handleAssetUrl, handleDiscard, handleListMoments, handleRestoreMoment, handleMomentDetail } from "../lib/moments";
import { sealSession, SESSION_COOKIE } from "../lib/session";

const SECRET = "s".repeat(40);
let pool: Pool;
const s3 = new MemoryS3();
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

const d = () => ({ pool, secret: SECRET, s3, adjustMarginMs: 5000 });
async function as(userId: string, url: string, init: RequestInit = {}) {
  const c = await sealSession({ userId, role: "user" }, SECRET);
  return new Request(url, { ...init, headers: { cookie: `${SESSION_COOKIE}=${c}`, "content-type": "application/json" } });
}
const post = (body?: unknown) => ({ method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });

/** Usuário com monitor, momento pendente, asset e projeto (clipe: in 3200, out 41000, asset de 44 s). */
async function seedCut(userId: string, o: { state?: string; createdOffsetSec?: number } = {}) {
  const prof = (await pool.query("INSERT INTO cut_profiles (user_id, name) VALUES ($1,'p') RETURNING id", [userId])).rows[0].id;
  const monitorId = (
    await pool.query(
      `INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status) VALUES ($1,$2,'canal','buffer',$3,'running') RETURNING id`,
      [userId, `c${randomUUID().slice(0, 6)}`, prof],
    )
  ).rows[0].id;
  const momentId = (
    await pool.query(
      `INSERT INTO moments (monitor_id, start_ts, end_ts, peak_ts, score, reason, source, state, created_at)
       VALUES ($1, now(), now() + interval '20 s', now() + interval '10 s', 0.77, 'chat_spike', 'buffer', $2, now() + ($3 || ' seconds')::interval) RETURNING id`,
      [monitorId, o.state ?? "pending", String(o.createdOffsetSec ?? 0)],
    )
  ).rows[0].id;
  const assetId = randomUUID();
  const projectId = randomUUID();
  const doc: any = structuredClone(example);
  doc.id = projectId;
  doc.assets[0].id = assetId;
  doc.assets[0].storageKey = `cuts/${userId}/${assetId}.mp4`;
  doc.tracks[0].clips[0].assetId = assetId;
  await s3.put(doc.assets[0].storageKey, "video");
  await pool.query("INSERT INTO assets (id, user_id, kind, origin, storage_key, duration_ms, expires_at) VALUES ($1,$2,'video','live_buffer',$3,44000, now() + interval '48 hours')", [assetId, userId, doc.assets[0].storageKey]);
  await pool.query("INSERT INTO projects (id, user_id, moment_id, title, schema_version, revision, doc) VALUES ($1,$2,$3,'t','1.0.0',1,$4)", [projectId, userId, momentId, JSON.stringify(doc)]);
  await pool.query("UPDATE assets SET project_id = $2 WHERE id = $1", [assetId, projectId]);
  return { monitorId, momentId, assetId, projectId };
}

const CAM = { camera: { x: 0, y: 0, w: 0.25, h: 0.25 }, action: null };
const framing = async (userId: string, momentId: string, body: unknown) => handleFraming(await as(userId, "http://x/", post(body)), momentId, d());
const docOf = async (projectId: string) => (await pool.query("SELECT doc FROM projects WHERE id = $1", [projectId])).rows[0].doc;

describe("formato e enquadramento do corte", () => {
  it("troca para horizontal e volta para vertical sem perder a câmera deste corte", async () => {
    const a = await seedUser(pool);
    const c = await seedCut(a);
    expect((await framing(a, c.momentId, { aspect: "9:16", framing: CAM })).status).toBe(200);
    expect((await docOf(c.projectId)).tracks[1].id).toBe("t_camera");
    expect((await framing(a, c.momentId, { aspect: "16:9" })).status).toBe(200);
    let doc = await docOf(c.projectId);
    expect(doc.format.aspect).toBe("16:9");
    expect(doc.tracks.some((t: any) => t.id === "t_camera")).toBe(false);
    await framing(a, c.momentId, { aspect: "9:16" });
    doc = await docOf(c.projectId);
    expect(doc.tracks[1].id).toBe("t_camera");
    expect(doc.revision).toBe(4);
    expect(validateProject(doc).ok).toBe(true);
    // sem "usar nos próximos", nada fica salvo no canal
    expect((await pool.query("SELECT count(*)::int n FROM channel_framing")).rows[0].n).toBe(0);
    expect((await pool.query("SELECT edited_at FROM projects WHERE id = $1", [c.projectId])).rows[0].edited_at).toBeNull();
  });

  it("lembrar o canal vale para os pendentes não editados do mesmo canal, e só para eles", async () => {
    const a = await seedUser(pool);
    const b = await seedUser(pool);
    const [este, pendente, editado, aprovado, alheio] = [await seedCut(a), await seedCut(a), await seedCut(a), await seedCut(a, { state: "approved" }), await seedCut(b)];
    const outroCanal = await seedCut(a);
    await pool.query("UPDATE monitors SET channel_login = 'outro' WHERE id = $1", [outroCanal.monitorId]);
    await pool.query("UPDATE projects SET edited_at = now() WHERE id = $1", [editado.projectId]);
    expect((await framing(a, este.momentId, { aspect: "9:16", framing: CAM, remember: true })).status).toBe(200);
    const comCamera = async (p: { projectId: string }) => (await docOf(p.projectId)).tracks.some((t: any) => t.id === "t_camera");
    expect([await comCamera(este), await comCamera(pendente)]).toEqual([true, true]);
    for (const p of [editado, aprovado, alheio, outroCanal]) expect(await comCamera(p)).toBe(false);
    expect((await pool.query("SELECT user_id, channel_login FROM channel_framing")).rows).toEqual([{ user_id: a, channel_login: "canal" }]);
    const det = (await (await handleMomentDetail(await as(a, "http://x/"), aprovado.momentId, d())).json()) as any;
    expect(det.framing).toEqual(CAM); // a tela já abre com o que foi salvo para o canal
  });

  it("o detalhe traz as camadas, o formato e o tamanho da live", async () => {
    const a = await seedUser(pool);
    const c = await seedCut(a);
    await framing(a, c.momentId, { aspect: "9:16", framing: CAM });
    const det = (await (await handleMomentDetail(await as(a, "http://x/"), c.momentId, d())).json()) as any;
    expect(det).toMatchObject({ aspect: "9:16", source: { width: 1920, height: 1080 }, output: { width: 1080, height: 1920 }, framing: CAM });
    expect(det.layers).toHaveLength(2);
    expect(det.layers[1].frame.y).toBe(0);
  });

  it("recusa formato ou caixa inválidos (422), corte alheio (404) e vídeo apagado (410)", async () => {
    const a = await seedUser(pool);
    const b = await seedUser(pool);
    const c = await seedCut(a);
    for (const body of [{}, { aspect: "1:1" }, { aspect: "9:16", framing: { camera: { x: 2, y: 0, w: 1, h: 1 }, action: null } }, { aspect: "9:16", framing: null }]) {
      expect((await framing(a, c.momentId, body)).status, JSON.stringify(body)).toBe(422);
    }
    expect((await framing(b, c.momentId, { aspect: "16:9" })).status).toBe(404);
    await pool.query("UPDATE assets SET deleted_at = now() WHERE id = $1", [c.assetId]);
    expect((await framing(a, c.momentId, { aspect: "16:9" })).status).toBe(410);
    expect((await docOf(c.projectId)).revision).toBe(1);
  });
});

describe("lista de momentos", () => {
  it("devolve só os do usuário, do mais novo ao mais antigo, com assetId", async () => {
    const a = await seedUser(pool);
    const b = await seedUser(pool);
    const m1 = await seedCut(a, { createdOffsetSec: 0 });
    const m2 = await seedCut(a, { createdOffsetSec: 10 });
    await seedCut(b);
    const res = await handleListMoments(await as(a, "http://x/api/moments?state=pending"), d());
    const list = (await res.json()) as { id: string; assetId?: string; score: number; reason: string }[];
    expect(list.map((m) => m.id)).toEqual([m2.momentId, m1.momentId]);
    expect(list[0]).toMatchObject({ assetId: m2.assetId, reason: "chat_spike" });
    expect(list[0]!.score).toBeCloseTo(0.77);
  });

  it("filtra por estado e por monitor", async () => {
    const a = await seedUser(pool);
    const p = await seedCut(a);
    const ap = await seedCut(a, { state: "approved" });
    const byState = (await (await handleListMoments(await as(a, "http://x/api/moments?state=approved"), d())).json()) as { id: string }[];
    expect(byState.map((m) => m.id)).toEqual([ap.momentId]);
    const byMon = (await (await handleListMoments(await as(a, `http://x/api/moments?monitorId=${p.monitorId}`), d())).json()) as { id: string }[];
    expect(byMon.map((m) => m.id)).toEqual([p.momentId]);
  });

  it("estado ou monitor inválidos => 422; sem sessão => 401", async () => {
    const a = await seedUser(pool);
    expect((await handleListMoments(await as(a, "http://x/api/moments?state=banana"), d())).status).toBe(422);
    expect((await handleListMoments(await as(a, "http://x/api/moments?monitorId=xx"), d())).status).toBe(422);
    expect((await handleListMoments(new Request("http://x/api/moments"), d())).status).toBe(401);
  });
});

describe("aprovar, descartar e ajustar", () => {
  it("aprovar grava feedback e estado, dá 7 dias ao vídeo e devolve o projeto", async () => {
    const a = await seedUser(pool);
    const c = await seedCut(a);
    const res = await handleApprove(await as(a, `http://x/api/moments/${c.momentId}/approve`, post()), c.momentId, d());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ projectId: c.projectId });
    expect((await pool.query("SELECT state, decided_at IS NOT NULL AS decided FROM moments WHERE id = $1", [c.momentId])).rows[0]).toEqual({ state: "approved", decided_at: undefined, decided: true });
    const dias = (await pool.query("SELECT round(extract(epoch FROM (expires_at - now())) / 86400, 2)::float AS d FROM assets WHERE id = $1", [c.assetId])).rows[0].d;
    expect(dias).toBe(7);
    const fb = (await pool.query("SELECT decision, user_id FROM moment_feedback WHERE moment_id = $1", [c.momentId])).rows;
    expect(fb).toEqual([{ decision: "approved", user_id: a }]);
  });

  it("aprovar duas vezes é idempotente (um só feedback)", async () => {
    const a = await seedUser(pool);
    const c = await seedCut(a);
    for (let i = 0; i < 2; i++) expect((await handleApprove(await as(a, `http://x/api/moments/${c.momentId}/approve`, post()), c.momentId, d())).status).toBe(200);
    expect((await pool.query("SELECT count(*)::int n FROM moment_feedback WHERE moment_id = $1", [c.momentId])).rows[0].n).toBe(1);
  });

  it("descartar marca descartado, guarda o vídeo por 1 hora (dá para restaurar) e é idempotente", async () => {
    const a = await seedUser(pool);
    const c = await seedCut(a);
    for (let i = 0; i < 2; i++) expect((await handleDiscard(await as(a, `http://x/api/moments/${c.momentId}/discard`, post()), c.momentId, d())).status).toBe(200);
    expect((await pool.query("SELECT state FROM moments WHERE id = $1", [c.momentId])).rows[0].state).toBe("discarded");
    const keep = (await pool.query("SELECT extract(epoch FROM (expires_at - now())) / 3600 AS horas FROM assets WHERE id = $1", [c.assetId])).rows[0].horas;
    expect(Number(keep)).toBeGreaterThan(0.9);
    expect(Number(keep)).toBeLessThanOrEqual(1);
    expect((await pool.query("SELECT count(*)::int n FROM moment_feedback WHERE moment_id = $1", [c.momentId])).rows[0].n).toBe(1);
  });

  it("descartar um corte já aprovado vale (mudou de ideia): vira descartado, o voto de aprovação sai, o projeto é preservado e o vídeo guardado 1 hora", async () => {
    const a = await seedUser(pool);
    const ap = await seedCut(a);
    await handleApprove(await as(a, "http://x/", post()), ap.momentId, d()); // aprova de verdade e grava o voto
    expect((await pool.query("SELECT decision FROM moment_feedback WHERE moment_id = $1", [ap.momentId])).rows).toEqual([{ decision: "approved" }]);
    expect((await handleDiscard(await as(a, `http://x/api/moments/${ap.momentId}/discard`, post()), ap.momentId, d())).status).toBe(200);
    expect((await pool.query("SELECT state FROM moments WHERE id = $1", [ap.momentId])).rows[0].state).toBe("discarded");
    expect((await pool.query("SELECT decision FROM moment_feedback WHERE moment_id = $1", [ap.momentId])).rows).toEqual([{ decision: "discarded" }]);
    expect((await pool.query("SELECT deleted_at FROM projects WHERE id = $1", [ap.projectId])).rows[0].deleted_at).toBeNull();
    const horas = (await pool.query("SELECT extract(epoch FROM (expires_at - now())) / 3600 AS h FROM assets WHERE id = $1", [ap.assetId])).rows[0].h;
    expect(Number(horas)).toBeLessThanOrEqual(1);
  });

  it("reaprovar depois de restaurar não renova os 7 dias, e a lista informa quando o vídeo vence", async () => {
    const a = await seedUser(pool);
    const c = await seedCut(a);
    const call = async (h: typeof handleApprove) => h(await as(a, "http://x/", post()), c.momentId, d());
    await call(handleApprove);
    await pool.query("UPDATE moments SET signals = jsonb_set(signals, '{approvedAt}', to_jsonb($2::bigint)) WHERE id = $1", [c.momentId, Date.now() - 5 * 86_400_000]);
    await call(handleDiscard);
    await call(handleRestoreMoment);
    await call(handleApprove);
    const list = (await (await handleListMoments(await as(a, "http://x/api/moments"), d())).json()) as { id: string; expiresAt: number }[];
    expect(Math.round((list.find((m) => m.id === c.momentId)!.expiresAt - Date.now()) / 86_400_000)).toBe(2);
    // restaurado depois dos 7 dias: reaprovar não pode apagar na hora; vale o que já tinha como pendente (48 h)
    await pool.query("UPDATE moments SET signals = jsonb_set(signals, '{approvedAt}', to_jsonb($2::bigint)) WHERE id = $1", [c.momentId, Date.now() - 9 * 86_400_000]);
    await call(handleDiscard);
    await call(handleRestoreMoment);
    await call(handleApprove);
    const h = (await pool.query("SELECT round(extract(epoch FROM (expires_at - now())) / 3600)::int AS h FROM assets WHERE id = $1", [c.assetId])).rows[0].h;
    expect(h).toBe(48);
  });

  it("aprovar um expirado => 410", async () => {
    const a = await seedUser(pool);
    const ex = await seedCut(a, { state: "expired" });
    expect((await handleApprove(await as(a, `http://x/api/moments/${ex.momentId}/approve`, post()), ex.momentId, d())).status).toBe(410);
  });

  it("ajuste acima da margem é limitado (não rejeitado) e muda o clipe do projeto", async () => {
    const a = await seedUser(pool);
    const c = await seedCut(a);
    const res = await handleAdjust(await as(a, `http://x/api/moments/${c.momentId}/adjust`, post({ startAdjustMs: -9000, endAdjustMs: 2000 })), c.momentId, d());
    expect(res.status).toBe(200);
    const body = (await res.json()) as { startAdjustMs: number; endAdjustMs: number; revision: number };
    expect(body).toMatchObject({ startAdjustMs: -5000, endAdjustMs: 2000 });
    const doc = (await pool.query("SELECT doc, revision FROM projects WHERE id = $1", [c.projectId])).rows[0];
    const clip = doc.doc.tracks[0].clips[0];
    expect([clip.inMs, clip.outMs]).toEqual([3200 - 5000 < 0 ? 0 : 3200 - 5000, 41000 + 2000]);
    expect(doc.revision).toBe(2);
    expect(doc.doc.revision).toBe(2);
  });

  it("ajustar de novo parte do corte original, não acumula", async () => {
    const a = await seedUser(pool);
    const c = await seedCut(a);
    await handleAdjust(await as(a, `http://x/api/moments/${c.momentId}/adjust`, post({ startAdjustMs: 1000, endAdjustMs: 1000 })), c.momentId, d());
    await handleAdjust(await as(a, `http://x/api/moments/${c.momentId}/adjust`, post({ startAdjustMs: 1000, endAdjustMs: -1000 })), c.momentId, d());
    const clip = (await pool.query("SELECT doc FROM projects WHERE id = $1", [c.projectId])).rows[0].doc.tracks[0].clips[0];
    expect([clip.inMs, clip.outMs]).toEqual([4200, 40000]);
  });

  it("o ajuste vai para o feedback quando o corte é aprovado", async () => {
    const a = await seedUser(pool);
    const c = await seedCut(a);
    await handleAdjust(await as(a, `http://x/api/moments/${c.momentId}/adjust`, post({ startAdjustMs: -1500, endAdjustMs: 2500 })), c.momentId, d());
    await handleApprove(await as(a, `http://x/api/moments/${c.momentId}/approve`, post()), c.momentId, d());
    const fb = (await pool.query("SELECT start_adjust_ms, end_adjust_ms FROM moment_feedback WHERE moment_id = $1", [c.momentId])).rows[0];
    expect(fb).toEqual({ start_adjust_ms: -1500, end_adjust_ms: 2500 });
  });

  it("ajuste nunca passa dos limites do arquivo nem inverte o clipe", async () => {
    const a = await seedUser(pool);
    const c = await seedCut(a);
    await handleAdjust(await as(a, `http://x/api/moments/${c.momentId}/adjust`, post({ startAdjustMs: 5000, endAdjustMs: -5000 })), c.momentId, d());
    const clip = (await pool.query("SELECT doc FROM projects WHERE id = $1", [c.projectId])).rows[0].doc.tracks[0].clips[0];
    expect(clip.outMs).toBeGreaterThan(clip.inMs);
    expect(clip.outMs).toBeLessThanOrEqual(44000);
    expect(clip.inMs).toBeGreaterThanOrEqual(0);
  });

  it("dá para aparar quanto quiser para dentro (sobra ao menos 1 s) e a câmera acompanha", async () => {
    const a = await seedUser(pool);
    const c = await seedCut(a);
    await framing(a, c.momentId, { aspect: "9:16", framing: CAM });
    const adjust = (startAdjustMs: number, endAdjustMs: number) => as(a, "http://x/", post({ startAdjustMs, endAdjustMs })).then((r) => handleAdjust(r, c.momentId, d()));
    await adjust(20_000, -10_000);
    let doc = await docOf(c.projectId);
    expect(doc.tracks.slice(0, 2).map((t: any) => [t.clips[0].inMs, t.clips[0].outMs])).toEqual([[23_200, 31_000], [23_200, 31_000]]);
    await adjust(100_000, -100_000);
    doc = await docOf(c.projectId);
    expect(doc.tracks[0].clips[0].outMs - doc.tracks[0].clips[0].inMs).toBe(1000);
    expect(validateProject(doc).ok).toBe(true);
  });

  it("corpo de ajuste inválido => 422", async () => {
    const a = await seedUser(pool);
    const c = await seedCut(a);
    const res = await handleAdjust(await as(a, `http://x/api/moments/${c.momentId}/adjust`, post({ startAdjustMs: "x", endAdjustMs: 1 })), c.momentId, d());
    expect(res.status).toBe(422);
  });
});

describe("isolamento entre usuários (item 5 do Review Focus)", () => {
  it("aprovar, descartar, ajustar e pedir link do corte de outro usuário => 404 e nada muda", async () => {
    const a = await seedUser(pool);
    const b = await seedUser(pool);
    const c = await seedCut(b);
    expect((await handleApprove(await as(a, "http://x/", post()), c.momentId, d())).status).toBe(404);
    expect((await handleDiscard(await as(a, "http://x/", post()), c.momentId, d())).status).toBe(404);
    expect((await handleAdjust(await as(a, "http://x/", post({ startAdjustMs: 0, endAdjustMs: 0 })), c.momentId, d())).status).toBe(404);
    expect((await handleAssetUrl(await as(a, "http://x/"), c.assetId, d())).status).toBe(404);
    expect((await pool.query("SELECT state FROM moments WHERE id = $1", [c.momentId])).rows[0].state).toBe("pending");
    expect((await pool.query("SELECT count(*)::int n FROM moment_feedback")).rows[0].n).toBe(0);
  });

  it("id que não é uuid => 404", async () => {
    const a = await seedUser(pool);
    expect((await handleApprove(await as(a, "http://x/", post()), "xx", d())).status).toBe(404);
    expect((await handleAssetUrl(await as(a, "http://x/"), "xx", d())).status).toBe(404);
  });
});

describe("link do arquivo", () => {
  it("o dono recebe um link com validade de 10 min", async () => {
    const a = await seedUser(pool);
    const c = await seedCut(a);
    const res = await handleAssetUrl(await as(a, "http://x/"), c.assetId, d());
    expect(res.status).toBe(200);
    expect(((await res.json()) as { url: string }).url).toMatch(/ttl=600$/);
  });

  it("arquivo já apagado => 404", async () => {
    const a = await seedUser(pool);
    const c = await seedCut(a);
    await pool.query("UPDATE assets SET deleted_at = now() WHERE id = $1", [c.assetId]);
    expect((await handleAssetUrl(await as(a, "http://x/"), c.assetId, d())).status).toBe(404);
  });
});
describe("formato do corte (9:16 ou 16:9)", () => {
  it("a lista e o detalhe informam o formato escolhido no perfil/projeto", async () => {
    const a = await seedUser(pool);
    const c = await seedCut(a);
    const first = async () => ((await (await handleListMoments(await as(a, "http://x/api/moments"), d())).json()) as any[])[0];
    expect((await first()).aspect).toBe("9:16");
    await pool.query("UPDATE cut_profiles SET aspect = '16:9' WHERE user_id = $1", [a]);
    await pool.query("UPDATE projects SET doc = jsonb_set(doc, '{format,aspect}', '\"16:9\"') WHERE moment_id = $1", [c.momentId]);
    expect((await first()).aspect).toBe("16:9");
    const det = (await (await handleMomentDetail(await as(a, "http://x/"), c.momentId, d())).json()) as any;
    expect(det.aspect).toBe("16:9");
  });
});

describe("detalhe do corte", () => {
  it("devolve a janela do clipe, o ajuste salvo e as mensagens por segundo do chat", async () => {
    const a = await seedUser(pool);
    const c = await seedCut(a);
    const { s, e } = (await pool.query("SELECT extract(epoch FROM start_ts)*1000 AS s, extract(epoch FROM end_ts)*1000 AS e FROM moments WHERE id=$1", [c.momentId])).rows[0];
    // janela de 5 s que começa 5 s antes do corte: 50 msgs => 10/s nos 5 primeiros segundos
    await pool.query("INSERT INTO chat_windows (monitor_id, window_start, window_ms, msgs, unique_chatters) VALUES ($1, to_timestamp($2/1000.0), 5000, 50, 9)", [c.monitorId, Number(s) - 5000]);
    await handleAdjust(await as(a, "http://x/", post({ startAdjustMs: -2000, endAdjustMs: 1000 })), c.momentId, d());
    const res = await handleMomentDetail(await as(a, "http://x/"), c.momentId, d());
    expect(res.status).toBe(200);
    const b = (await res.json()) as any;
    expect(b).toMatchObject({ originalInMs: 3200, originalOutMs: 41000, assetDurationMs: 44000, marginMs: 5000, adjust: { startAdjustMs: -2000, endAdjustMs: 1000 } });
    expect(b.chat).toHaveLength(Math.ceil((Number(e) - Number(s) + 10000) / 1000));
    expect(b.chat.slice(0, 5)).toEqual([10, 10, 10, 10, 10]);
    expect(b.chat[5]).toBe(0);
  });

  it("devolve o volume por segundo alinhado ao gráfico (−5 s antes do corte até +5 s depois); sem medição, lista vazia", async () => {
    const a = await seedUser(pool);
    const c = await seedCut(a);
    const get = async () => (await (await handleMomentDetail(await as(a, "http://x/"), c.momentId, d())).json()) as any;
    expect((await get()).volume).toEqual([]);
    // segundo i do arquivo vale -50 + i dB; o clipe começa em 3,2 s do arquivo, então o gráfico (que abre 5 s antes) começa no segundo -2
    await pool.query("UPDATE moments SET signals = signals || $2::jsonb WHERE id = $1", [c.momentId, JSON.stringify({ volumeDb: Array.from({ length: 20 }, (_, i) => -50 + i) })]);
    const b = await get();
    expect(b.volume).toHaveLength(b.chat.length || Math.ceil((b.endTs - b.startTs + 10000) / 1000));
    expect(b.volume.slice(0, 4)).toEqual([-90, -90, -50, -49]); // antes do arquivo começar vale o piso de -90 dB
    expect(b.volume[b.volume.length - 1]).toBe(-90); // depois do último segundo medido também
  });

  it("sem adjuste usa o clipe atual; de outro usuário => 404; sem sessão => 401", async () => {
    const a = await seedUser(pool);
    const b = await seedUser(pool);
    const c = await seedCut(a);
    const ok = (await (await handleMomentDetail(await as(a, "http://x/"), c.momentId, d())).json()) as any;
    expect(ok.adjust).toEqual({ startAdjustMs: 0, endAdjustMs: 0 });
    expect((await handleMomentDetail(await as(b, "http://x/"), c.momentId, d())).status).toBe(404);
    expect((await handleMomentDetail(new Request("http://x/"), c.momentId, d())).status).toBe(401);
  });
});

describe("restaurar corte descartado", () => {
  const restore = async (u: string, id: string) => handleRestoreMoment(await as(u, "http://x/", post()), id, d());
  const discard = async (u: string, id: string) => handleDiscard(await as(u, "http://x/", post()), id, d());

  it("volta para Pendentes, devolve 48 h de validade ao vídeo e apaga o voto de descarte", async () => {
    const a = await seedUser(pool);
    const c = await seedCut(a);
    await discard(a, c.momentId);
    expect((await restore(a, c.momentId)).status).toBe(200);
    const m = (await pool.query("SELECT state, decided_at FROM moments WHERE id = $1", [c.momentId])).rows[0];
    expect(m).toEqual({ state: "pending", decided_at: null });
    const h = (await pool.query("SELECT extract(epoch FROM (expires_at - now())) / 3600 AS horas FROM assets WHERE id = $1", [c.assetId])).rows[0].horas;
    expect(Number(h)).toBeGreaterThan(47.9);
    expect(Number(h)).toBeLessThanOrEqual(48);
    expect((await pool.query("SELECT count(*)::int n FROM moment_feedback WHERE moment_id = $1", [c.momentId])).rows[0].n).toBe(0);
    const pend = (await (await handleListMoments(await as(a, "http://x/api/moments?state=pending"), d())).json()) as { id: string }[];
    expect(pend.map((x) => x.id)).toEqual([c.momentId]);
  });

  it("só vale para descartado: pendente/aprovado => 409; vídeo já apagado => 410; excluído ou de outro usuário => 404; sem sessão => 401", async () => {
    const a = await seedUser(pool);
    const b = await seedUser(pool);
    const pend = await seedCut(a);
    const appr = await seedCut(a, { state: "approved" });
    expect((await restore(a, pend.momentId)).status).toBe(409);
    expect((await restore(a, appr.momentId)).status).toBe(409);
    const gone = await seedCut(a);
    await discard(a, gone.momentId);
    await pool.query("UPDATE assets SET deleted_at = now() WHERE id = $1", [gone.assetId]);
    expect((await restore(a, gone.momentId)).status).toBe(410);
    const other = await seedCut(a);
    await discard(a, other.momentId);
    expect((await restore(b, other.momentId)).status).toBe(404);
    await handleDeleteMoment(await as(a, "http://x/", { method: "DELETE" }), other.momentId, d());
    expect((await restore(a, other.momentId)).status).toBe(404);
    expect((await handleRestoreMoment(new Request("http://x/", { method: "POST" }), other.momentId, d())).status).toBe(401);
  });
});

describe("excluir corte", () => {
  const del = async (u: string, id: string) => handleDeleteMoment(await as(u, "http://x/", { method: "DELETE" }), id, d());

  it("some da lista, apaga o projeto e manda o vídeo para a faxina; vale para corte aprovado também", async () => {
    const a = await seedUser(pool);
    const pend = await seedCut(a);
    const appr = await seedCut(a, { state: "approved" });
    const keep = await seedCut(a);
    expect((await del(a, pend.momentId)).status).toBe(200);
    expect((await del(a, appr.momentId)).status).toBe(200);
    const list = (await (await handleListMoments(await as(a, "http://x/api/moments"), d())).json()) as { id: string }[];
    expect(list.map((m) => m.id)).toEqual([keep.momentId]);
    for (const c of [pend, appr]) {
      expect((await pool.query("SELECT deleted_at FROM projects WHERE id = $1", [c.projectId])).rows[0].deleted_at).not.toBeNull();
      expect((await pool.query("SELECT expires_at <= now() AS due FROM assets WHERE id = $1", [c.assetId])).rows[0].due).toBe(true);
    }
    // o outro corte continua intacto
    expect((await pool.query("SELECT deleted_at FROM projects WHERE id = $1", [keep.projectId])).rows[0].deleted_at).toBeNull();
  });

  it("repetir é inofensivo; depois de excluído, aprovar/ajustar/detalhe dão 404; a decisão já gravada continua no banco", async () => {
    const a = await seedUser(pool);
    const c = await seedCut(a);
    await handleDiscard(await as(a, "http://x/", post()), c.momentId, d());
    expect((await del(a, c.momentId)).status).toBe(200);
    expect((await del(a, c.momentId)).status).toBe(200);
    expect((await handleApprove(await as(a, "http://x/", post()), c.momentId, d())).status).toBe(404);
    expect((await handleMomentDetail(await as(a, "http://x/"), c.momentId, d())).status).toBe(404);
    expect((await pool.query("SELECT count(*)::int AS n FROM moment_feedback WHERE moment_id = $1", [c.momentId])).rows[0].n).toBe(1);
  });

  it("de outro usuário => 404 e nada é apagado; sem sessão => 401", async () => {
    const a = await seedUser(pool);
    const b = await seedUser(pool);
    const c = await seedCut(a);
    expect((await del(b, c.momentId)).status).toBe(404);
    expect((await pool.query("SELECT deleted_at FROM moments WHERE id = $1", [c.momentId])).rows[0].deleted_at).toBeNull();
    expect((await handleDeleteMoment(new Request("http://x/", { method: "DELETE" }), c.momentId, d())).status).toBe(401);
  });
});

describe("miniatura do corte", () => {
  it("o dono recebe o JPEG; sem miniatura, outro usuário ou sem sessão => 404/401", async () => {
    const a = await seedUser(pool);
    const b = await seedUser(pool);
    const c = await seedCut(a);
    expect((await handleAssetThumb(await as(a, "http://x/"), c.assetId, d())).status).toBe(404); // ainda não existe
    await s3.put(thumbKey(c.assetId), Buffer.from([0xff, 0xd8, 1, 2]));
    const ok = await handleAssetThumb(await as(a, "http://x/"), c.assetId, d());
    expect(ok.status).toBe(200);
    expect(ok.headers.get("content-type")).toBe("image/jpeg");
    expect([...Buffer.from(await ok.arrayBuffer())]).toEqual([0xff, 0xd8, 1, 2]);
    expect((await handleAssetThumb(await as(b, "http://x/"), c.assetId, d())).status).toBe(404);
    expect((await handleAssetThumb(new Request("http://x/"), c.assetId, d())).status).toBe(401);
  });

  it("vídeo enviado pela pessoa (sem miniatura do worker): gera a miniatura na hora e guarda", async () => {
    const { execFileSync } = await import("node:child_process");
    const { mkdtempSync, readFileSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const dir = mkdtempSync(join(tmpdir(), "alx-thumb-"));
    const mp4 = join(dir, "v.mp4");
    execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc=size=320x180:rate=10:duration=2", "-pix_fmt", "yuv420p", "-y", mp4]);
    const u = await seedUser(pool);
    const assetId = randomUUID();
    const key = `uploads/${u}/${assetId}.mp4`;
    await s3.put(key, readFileSync(mp4));
    await pool.query("INSERT INTO assets (id, user_id, kind, origin, storage_key, size_bytes) VALUES ($1,$2,'video','upload',$3,1)", [assetId, u, key]);
    const r = await handleAssetThumb(await as(u, "http://x/"), assetId, d());
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("image/jpeg");
    const b = Buffer.from(await r.arrayBuffer());
    expect([b[0], b[1]]).toEqual([0xff, 0xd8]);
    expect((await s3.get(thumbKey(assetId))).length).toBe(b.length); // ficou guardada para as próximas
  });
});

describe("bytes do arquivo", () => {
  it("o dono baixa o arquivo; outro usuario recebe 404", async () => {
    const a = await seedUser(pool);
    const b = await seedUser(pool);
    const c = await seedCut(a);
    const ok = await handleAssetFile(await as(a, "http://x/"), c.assetId, d());
    expect(ok.status).toBe(200);
    expect(Buffer.from(await ok.arrayBuffer()).toString()).toBe("video");
    expect((await handleAssetFile(await as(b, "http://x/"), c.assetId, d())).status).toBe(404);
    expect((await handleAssetFile(new Request("http://x/"), c.assetId, d())).status).toBe(401);
  });

  it("?proxy=1 entrega a cópia leve da prévia; sem cópia, cai no original; sem o parâmetro, o original sempre", async () => {
    const a = await seedUser(pool);
    const c = await seedCut(a);
    const body = async (r: Response) => Buffer.from(await r.arrayBuffer()).toString();
    expect(await body(await handleAssetFile(await as(a, "http://x/?proxy=1"), c.assetId, d()))).toBe("video"); // ainda não existe cópia
    await s3.put(proxyKey(c.assetId), Buffer.from("leve"));
    expect(await body(await handleAssetFile(await as(a, "http://x/?proxy=1"), c.assetId, d()))).toBe("leve");
    expect(await body(await handleAssetFile(await as(a, "http://x/"), c.assetId, d()))).toBe("video"); // download/exportação usam o original
  });
});
