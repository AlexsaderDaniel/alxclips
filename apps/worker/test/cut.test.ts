import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { validateProject } from "@alx/project";
import { MemoryS3, proxyKey, thumbKey } from "@alx/storage";
import { BufferRecorder } from "../src/capture/recorder";
import { cutMoment } from "../src/cutter/cut";

const BASE = Date.UTC(2026, 10, 23, 12, 0, 0);
let pool: Pool;
let dir: string;
let sample: string;
let s3: MemoryS3;
let userId: string;
let monitorId: string;

beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
  dir = mkdtempSync(join(tmpdir(), "alx-cut-"));
  sample = join(dir, "fonte.mp4");
  execFileSync("ffmpeg", [
    "-v", "error", "-y",
    "-f", "lavfi", "-i", "testsrc2=size=1280x720:rate=30",
    "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000",
    "-t", "40", "-c:v", "libx264", "-preset", "ultrafast", "-g", "30", "-keyint_min", "30", "-sc_threshold", "0",
    "-c:a", "aac", "-shortest", sample,
  ]);
}, 60_000);
afterAll(async () => {
  await pool.end();
  rmSync(dir, { recursive: true, force: true });
});

beforeEach(async () => {
  await pool.query("TRUNCATE users CASCADE");
  await pool.query("TRUNCATE cost_events");
  userId = await seedUser(pool);
  const prof = (await pool.query("INSERT INTO cut_profiles (user_id, name, is_default) VALUES ($1,'p',true) RETURNING id", [userId])).rows[0].id;
  monitorId = (
    await pool.query(
      `INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status)
       VALUES ($1,'141981764','canal_x','buffer',$2,'running') RETURNING id`,
      [userId, prof],
    )
  ).rows[0].id;
  s3 = new MemoryS3();
  const h = await new BufferRecorder({ pool, s3, source: async () => ["-i", sample], ttlMin: 15, now: () => BASE }).start(monitorId);
  await h.finished;
}, 60_000);

const at = (ms: number) => new Date(BASE + ms).toISOString();
async function moment(startMs: number, endMs: number) {
  return (
    await pool.query(
      `INSERT INTO moments (monitor_id, start_ts, end_ts, peak_ts, score, reason, signals, source)
       VALUES ($1,$2,$3,$4,0.8,'chat_spike','{"msgsPerSec":9}','buffer') RETURNING id`,
      [monitorId, at(startMs), at(endMs), at((startMs + endMs) / 2)],
    )
  ).rows[0].id as string;
}
const probeDuration = (file: string) =>
  Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).toString().trim());

const deps = () => ({ pool, s3, now: () => BASE + 60_000, adjustMarginMs: 5000, pendingTtlH: 48 });

describe("cutMoment", () => {
  it("canal com a câmera marcada: o corte novo já sai com as duas camadas; enquadramento de outro canal não vale", async () => {
    const framing = { camera: { x: 0, y: 0, w: 0.25, h: 0.25 }, action: null };
    const save = (channel: string) => pool.query("INSERT INTO channel_framing (user_id, channel_login, framing) VALUES ($1,$2,$3)", [userId, channel, JSON.stringify(framing)]);
    const doc = async (id: string) => (await pool.query("SELECT doc FROM projects WHERE moment_id = $1", [id])).rows[0].doc;
    await save("outro_canal");
    const sem = await moment(5000, 15_000);
    await cutMoment(deps(), sem);
    expect((await doc(sem)).tracks).toHaveLength(1);
    await save("canal_x");
    const com = await moment(20_000, 30_000);
    await cutMoment(deps(), com);
    const d = await doc(com);
    expect(d.tracks.map((t: { id: string }) => t.id)).toEqual(["t_video", "t_camera"]);
    expect(validateProject(d).ok).toBe(true);
  }, 60_000);

  it("janela de 20 s (+5 s de cada lado) vira um MP4 de ~30 s, projeto válido e asset com validade", async () => {
    const id = await moment(10_000, 30_000);
    const r = await cutMoment(deps(), id);
    if ("expired" in r) throw new Error("não devia expirar");
    const asset = (await pool.query("SELECT * FROM assets WHERE id = $1", [r.assetId])).rows[0];
    expect(asset.user_id).toBe(userId);
    expect(asset.origin).toBe("live_buffer");
    expect(asset.project_id).toBe(r.projectId);
    expect(new Date(asset.expires_at).getTime()).toBe(BASE + 60_000 + 48 * 3600_000);
    const file = join(dir, "saida.mp4");
    writeFileSync(file, await s3.get(asset.storage_key));
    expect(Math.abs(probeDuration(file) - 30)).toBeLessThanOrEqual(0.5);
    const proj = (await pool.query("SELECT * FROM projects WHERE id = $1", [r.projectId])).rows[0];
    expect(proj.user_id).toBe(userId);
    expect(proj.moment_id).toBe(id);
    expect(proj.doc.id).toBe(r.projectId);
    expect(validateProject(proj.doc).ok).toBe(true);
    const clip = proj.doc.tracks[0].clips[0];
    expect([clip.inMs, clip.outMs]).toEqual([5000, 25_000]);
    expect(proj.doc.assets[0].id).toBe(r.assetId);
    const ver = (await pool.query("SELECT revision, created_by_kind FROM project_versions WHERE project_id = $1", [r.projectId])).rows;
    expect(ver).toEqual([{ revision: 1, created_by_kind: "ai" }]);
    expect(readFileSync(file).length).toBeGreaterThan(1000);
  }, 60_000);

  it("o corte tem um quadro-chave por segundo (o editor decodifica a partir do último: com o intervalo longo de ~8 s a prévia trava ao pular e arrastar)", async () => {
    const r = await cutMoment(deps(), await moment(10_000, 30_000));
    if ("expired" in r) throw new Error("não devia expirar");
    const asset = (await pool.query("SELECT storage_key FROM assets WHERE id = $1", [r.assetId])).rows[0];
    const file = join(dir, "gop.mp4");
    writeFileSync(file, await s3.get(asset.storage_key));
    const keys = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-skip_frame", "nokey", "-show_entries", "frame=pts_time", "-of", "csv=p=0", file])
      .toString().trim().split(/\r?\n/).map(Number);
    expect(keys.length).toBeGreaterThanOrEqual(28); // ~30 s de corte
    const gaps = keys.slice(1).map((k, i) => k - keys[i]!);
    expect(Math.max(...gaps)).toBeLessThanOrEqual(1.1);
  }, 60_000);

  it("guarda a cópia leve (proxy) para a prévia do editor: no máximo 1080p e 30 quadros/s, quadro-chave por segundo, mesma duração; o original não muda", async () => {
    const r = await cutMoment(deps(), await moment(10_000, 30_000));
    if ("expired" in r) throw new Error("não devia expirar");
    const orig = (await pool.query("SELECT storage_key FROM assets WHERE id = $1", [r.assetId])).rows[0].storage_key as string;
    const file = join(dir, "proxy.mp4");
    writeFileSync(file, await s3.get(proxyKey(r.assetId)));
    const info = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=height,r_frame_rate", "-of", "csv=p=0", file]).toString().trim();
    const [h, fps] = info.split(",") as [string, string];
    const [n, dn] = fps.split("/").map(Number) as [number, number];
    expect(Number(h)).toBeLessThanOrEqual(1080);
    expect(n / dn).toBeLessThanOrEqual(30);
    expect(Math.abs(probeDuration(file) - 30)).toBeLessThanOrEqual(0.5);
    const keys = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-skip_frame", "nokey", "-show_entries", "frame=pts_time", "-of", "csv=p=0", file])
      .toString().trim().split(/\r?\n/).map(Number);
    expect(Math.max(...keys.slice(1).map((k, i) => k - keys[i]!))).toBeLessThanOrEqual(1.1);
    expect((await s3.get(orig)).length).toBeGreaterThan(1000); // o original continua lá, intacto
  }, 60_000);

  it("guarda uma miniatura JPEG do meio do corte em thumbs/<assetId>.jpg", async () => {
    const r = await cutMoment(deps(), await moment(10_000, 30_000));
    if ("expired" in r) throw new Error("não devia expirar");
    const jpg = await s3.get(thumbKey(r.assetId));
    expect([jpg[0], jpg[1]]).toEqual([0xff, 0xd8]); // assinatura de JPEG
    expect(jpg.length).toBeGreaterThan(1000);
  }, 60_000);

  it("guarda o volume de cada segundo do corte em signals.volumeDb (para o gráfico de pico dos cortes que não vêm do chat)", async () => {
    const id = await moment(10_000, 30_000);
    const r = await cutMoment(deps(), id);
    if ("expired" in r) throw new Error("não devia expirar");
    const sig = (await pool.query("SELECT signals FROM moments WHERE id = $1", [id])).rows[0].signals;
    expect(sig.msgsPerSec).toBe(9); // os outros sinais continuam
    expect(Math.abs(sig.volumeDb.length - 30)).toBeLessThanOrEqual(1); // um por segundo: ~30 s
    for (const db of sig.volumeDb) expect(db).toBeLessThan(0);
  }, 60_000);

  it("grava o custo do corte e não duplica quando o job repete (mesmo projeto devolvido)", async () => {
    const id = await moment(10_000, 30_000);
    const a = await cutMoment(deps(), id);
    const b = await cutMoment(deps(), id);
    expect(b).toEqual(a);
    const cost = (await pool.query("SELECT count(*)::int c, max(units) u FROM cost_events WHERE service = 'cut_second'")).rows[0];
    expect(cost.c).toBe(1);
    expect(Number(cost.u)).toBeGreaterThan(25);
    expect((await pool.query("SELECT count(*)::int c FROM projects WHERE moment_id = $1", [id])).rows[0].c).toBe(1);
  }, 60_000);

  it("segmentos já vencidos => { expired: true } e moments.state = 'expired' (não é erro)", async () => {
    const id = await moment(10_000, 30_000);
    const late = { ...deps(), now: () => BASE + 16 * 60_000 };
    expect(await cutMoment(late, id)).toEqual({ expired: true });
    expect((await pool.query("SELECT state FROM moments WHERE id = $1", [id])).rows[0].state).toBe("expired");
  }, 60_000);

  it("segmentos apagados pela faxina => expired", async () => {
    const id = await moment(10_000, 30_000);
    await pool.query("UPDATE buffer_segments SET deleted_at = now()");
    expect(await cutMoment(deps(), id)).toEqual({ expired: true });
  }, 60_000);

  it("lacuna de segmento: corta só o disponível e registra gapMs", async () => {
    const id = await moment(10_000, 30_000);
    // remove um segmento do meio da janela (~ 16 s a 20 s)
    const mid = (await pool.query("SELECT id FROM buffer_segments WHERE monitor_id = $1 ORDER BY start_ts OFFSET 4 LIMIT 1", [monitorId])).rows[0].id;
    await pool.query("UPDATE buffer_segments SET deleted_at = now() WHERE id = $1", [mid]);
    const r = await cutMoment(deps(), id);
    if ("expired" in r) throw new Error("não devia expirar");
    const sig = (await pool.query("SELECT signals FROM moments WHERE id = $1", [id])).rows[0].signals;
    expect(sig.gapMs).toBeGreaterThanOrEqual(3000);
    const key = (await pool.query("SELECT storage_key FROM assets WHERE id = $1", [r.assetId])).rows[0].storage_key;
    const file = join(dir, "lacuna.mp4");
    writeFileSync(file, await s3.get(key));
    expect(probeDuration(file)).toBeLessThan(28);
  }, 60_000);

  it("momento inexistente lança erro claro", async () => {
    await expect(cutMoment(deps(), "00000000-0000-0000-0000-000000000000")).rejects.toThrow(/não existe/);
  });
});