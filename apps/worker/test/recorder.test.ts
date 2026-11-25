import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { MemoryS3 } from "@alx/storage";
import { BufferRecorder } from "../src/capture/recorder";

let pool: Pool;
let dir: string;
let sample: string;
beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
  dir = mkdtempSync(join(tmpdir(), "alx-rec-"));
  sample = join(dir, "fonte.mp4");
  // fonte já codificada (H.264 + AAC) com keyframe a cada 1 s, para a cópia de fluxo cortar em 4 s exatos
  execFileSync("ffmpeg", [
    "-v", "error", "-y",
    "-f", "lavfi", "-i", "testsrc2=size=1280x720:rate=30",
    "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000",
    "-t", "12", "-c:v", "libx264", "-preset", "ultrafast", "-g", "30", "-keyint_min", "30", "-sc_threshold", "0",
    "-c:a", "aac", "-shortest", sample,
  ]);
}, 60_000);
afterAll(async () => {
  await pool.end();
  rmSync(dir, { recursive: true, force: true });
});

async function seedMonitor() {
  const u = await seedUser(pool);
  const prof = (await pool.query("INSERT INTO cut_profiles (user_id, name) VALUES ($1,'p') RETURNING id", [u])).rows[0].id;
  return (
    await pool.query(
      `INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status)
       VALUES ($1,'1','c','buffer',$2,'running') RETURNING id`,
      [u, prof],
    )
  ).rows[0].id as string;
}

describe("BufferRecorder", () => {
  it("12 s de fonte em segmentos de 4 s: grava >= 2 linhas com validade e os objetos no S3", async () => {
    const monitorId = await seedMonitor();
    const s3 = new MemoryS3();
    const NOW = Date.UTC(2026, 10, 23, 12, 0, 0);
    const rec = new BufferRecorder({ pool, s3, source: async () => ["-i", sample], ttlMin: 15, now: () => NOW });
    const h = await rec.start(monitorId);
    await h.finished;
    const rows = (
      await pool.query(
        `SELECT storage_key, floor(extract(epoch FROM start_ts)*1000)::bigint s, floor(extract(epoch FROM end_ts)*1000)::bigint e,
                floor(extract(epoch FROM expires_at)*1000)::bigint x FROM buffer_segments WHERE monitor_id = $1 ORDER BY start_ts`,
        [monitorId],
      )
    ).rows;
    expect(rows.length).toBeGreaterThanOrEqual(2);
    for (const r of rows) {
      expect(Number(r.x)).toBe(Number(r.e) - Number(r.e) + NOW + 15 * 60_000);
      expect(s3.has(r.storage_key)).toBe(true);
      expect(r.storage_key.startsWith(`buffer/${monitorId}/`)).toBe(true);
    }
    // contíguos e cobrindo ~12 s
    const total = Number(rows[rows.length - 1].e) - Number(rows[0].s);
    expect(total).toBeGreaterThan(10_000);
    expect(total).toBeLessThan(14_000);
    for (let i = 1; i < rows.length; i++) expect(Math.abs(Number(rows[i].s) - Number(rows[i - 1].e))).toBeLessThan(100);
  }, 60_000);

  it("stop() interrompe a gravação e devolve sem erro", async () => {
    const monitorId = await seedMonitor();
    const s3 = new MemoryS3();
    const rec = new BufferRecorder({ pool, s3, source: async () => ["-re", "-i", sample], ttlMin: 15, now: () => Date.now() });
    const h = await rec.start(monitorId);
    await new Promise((r) => setTimeout(r, 1500));
    await h.stop();
    await h.finished;
    expect(true).toBe(true);
  }, 60_000);

  it("fonte que falha (ffmpeg sai com erro) rejeita em finished com mensagem", async () => {
    const monitorId = await seedMonitor();
    const rec = new BufferRecorder({ pool, s3: new MemoryS3(), source: async () => ["-i", join(dir, "nao-existe.mp4")], ttlMin: 15, now: () => Date.now() });
    const h = await rec.start(monitorId);
    await expect(h.finished).rejects.toThrow(/ffmpeg/i);
  }, 30_000);
});
/** Fonte por tubo, como o streamlink -O: um processo escreve o vídeo e o ffmpeg do gravador lê da entrada padrão. */
function pipeFeeder(args: string[]) {
  const proc = spawn("ffmpeg", args, { stdio: ["ignore", "pipe", "pipe"] });
  let stderr = "";
  proc.stderr.on("data", (b: Buffer) => (stderr = (stderr + b.toString()).slice(-500)));
  const exited = new Promise<string | null>((res) => proc.on("exit", (code) => res(code === 0 || code === null ? null : stderr.trim() || `saiu com código ${code}`)));
  return { stdout: proc.stdout, kill: () => proc.kill(), exited };
}

describe("BufferRecorder com a fonte lida por tubo (streamlink)", () => {
  it("grava os segmentos de 4 s vindos do tubo, contínuos, sem buracos", async () => {
    const monitorId = await seedMonitor();
    const s3 = new MemoryS3();
    const rec = new BufferRecorder({ pool, s3, source: async () => ({ pipe: pipeFeeder(["-v", "error", "-i", sample, "-c", "copy", "-f", "mpegts", "pipe:1"]) }), ttlMin: 15, now: () => Date.now() });
    const h = await rec.start(monitorId);
    await h.finished;
    const rows = (await pool.query("SELECT floor(extract(epoch FROM start_ts)*1000)::bigint s, floor(extract(epoch FROM end_ts)*1000)::bigint e FROM buffer_segments WHERE monitor_id = $1 ORDER BY start_ts", [monitorId])).rows;
    expect(rows.length).toBeGreaterThanOrEqual(2);
    expect(Number(rows[rows.length - 1].e) - Number(rows[0].s)).toBeGreaterThan(10_000);
    for (let i = 1; i < rows.length; i++) expect(Math.abs(Number(rows[i].s) - Number(rows[i - 1].e))).toBeLessThan(100);
  }, 60_000);

  it("stop() encerra o gravador e também o processo que alimenta o tubo", async () => {
    const monitorId = await seedMonitor();
    const feeder = pipeFeeder(["-v", "error", "-re", "-i", sample, "-c", "copy", "-f", "mpegts", "pipe:1"]);
    const rec = new BufferRecorder({ pool, s3: new MemoryS3(), source: async () => ({ pipe: feeder }), ttlMin: 15, now: () => Date.now() });
    const h = await rec.start(monitorId);
    await new Promise((r) => setTimeout(r, 1500));
    await h.stop();
    await h.finished;
    expect(await Promise.race([feeder.exited.then(() => "parou"), new Promise((r) => setTimeout(() => r("ainda rodando"), 3000))])).toBe("parou");
  }, 60_000);

  it("se o processo da fonte falha (canal fora do ar), finished rejeita com a mensagem dele", async () => {
    const monitorId = await seedMonitor();
    const rec = new BufferRecorder({ pool, s3: new MemoryS3(), source: async () => ({ pipe: pipeFeeder(["-v", "error", "-i", join(dir, "nao-existe.mp4"), "-f", "mpegts", "pipe:1"]) }), ttlMin: 15, now: () => Date.now() });
    const h = await rec.start(monitorId);
    await expect(h.finished).rejects.toThrow(/nao-existe/);
  }, 30_000);
});

describe("volume por segmento", () => {
  it("mede o volume médio de cada segmento, grava no banco e avisa onSegment", async () => {
    const monitorId = await seedMonitor();
    const seen: (number | null)[] = [];
    const peaks: (number | null)[] = [];
    const rec = new BufferRecorder({ pool, s3: new MemoryS3(), source: async () => ["-i", sample], ttlMin: 15, now: () => Date.now(), onSegment: (s) => (seen.push(s.meanDb), peaks.push(s.maxDb)) });
    const h = await rec.start(monitorId);
    await h.finished;
    expect(seen.length).toBeGreaterThanOrEqual(2);
    for (const db of seen) {
      expect(db).not.toBeNull();
      expect(db as number).toBeGreaterThan(-45);
      expect(db as number).toBeLessThan(-5);
    }
    expect(peaks.every((p, i) => typeof p === "number" && p >= (seen[i] as number))).toBe(true);
    const rows = (await pool.query("SELECT mean_volume_db FROM buffer_segments WHERE monitor_id = $1", [monitorId])).rows;
    expect(rows.length).toBe(seen.length);
    expect(rows.every((r) => typeof r.mean_volume_db === "number")).toBe(true);
  }, 60_000);
});
