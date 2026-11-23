import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import type { Pool } from "pg";
import { priceOf, recordCost } from "@alx/costs";
import type { S3Like } from "@alx/storage";
import { buildProjectFromMoment } from "./project-from-moment";

const run = promisify(execFile);

export type CutDeps = {
  pool: Pool;
  s3: S3Like;
  now: () => number;
  adjustMarginMs: number;
  pendingTtlH: number;
  ffmpegPath?: string;
};
export type CutResult = { assetId: string; projectId: string } | { expired: true };

type Seg = { id: string; storage_key: string; s: number; e: number };

/** Corta o trecho de um momento a partir dos segmentos do buffer e cria o projeto editável. */
export async function cutMoment(d: CutDeps, momentId: string): Promise<CutResult> {
  const { pool } = d;
  const m = (
    await pool.query(
      `SELECT m.id, m.monitor_id, m.score::float AS score, m.reason, m.signals,
              floor(extract(epoch FROM m.start_ts) * 1000)::bigint AS s, floor(extract(epoch FROM m.end_ts) * 1000)::bigint AS e,
              mo.user_id, mo.channel_id, mo.channel_login,
              p.aspect, p.pad_before_ms, p.pad_after_ms
       FROM moments m JOIN monitors mo ON mo.id = m.monitor_id JOIN cut_profiles p ON p.id = mo.profile_id
       WHERE m.id = $1`,
      [momentId],
    )
  ).rows[0];
  if (!m) throw new Error(`Momento ${momentId} não existe`);

  const done = await existingResult(pool, momentId);
  if (done) return done;

  const start = Number(m.s);
  const end = Number(m.e);
  const winStart = start - d.adjustMarginMs;
  const winEnd = end + d.adjustMarginMs;
  const now = d.now();
  const segs: Seg[] = (
    await pool.query(
      `SELECT id, storage_key, floor(extract(epoch FROM start_ts) * 1000)::bigint AS s, floor(extract(epoch FROM end_ts) * 1000)::bigint AS e
       FROM buffer_segments
       WHERE monitor_id = $1 AND deleted_at IS NULL AND expires_at > to_timestamp($4::double precision / 1000)
         AND end_ts > to_timestamp($2::double precision / 1000) AND start_ts < to_timestamp($3::double precision / 1000)
       ORDER BY start_ts`,
      [m.monitor_id, winStart, winEnd, now],
    )
  ).rows.map((r) => ({ ...r, s: Number(r.s), e: Number(r.e) }));

  const overlapsCore = segs.some((s) => s.e > start && s.s < end);
  if (!overlapsCore) {
    await pool.query("UPDATE moments SET state = 'expired' WHERE id = $1 AND state = 'pending'", [momentId]);
    return { expired: true };
  }

  const first = segs[0] as Seg;
  const last = segs[segs.length - 1] as Seg;
  const from = Math.max(winStart, first.s);
  const to = Math.min(winEnd, last.e);
  const available = segs.reduce((acc, s) => acc + Math.max(0, Math.min(s.e, winEnd) - Math.max(s.s, winStart)), 0);
  const gapMs = Math.max(0, winEnd - winStart - available);

  const work = await mkdtemp(join(tmpdir(), "alx-cut-"));
  try {
    const lines: string[] = [];
    for (const [i, s] of segs.entries()) {
      const f = join(work, `s${i}.ts`);
      await writeFile(f, await d.s3.get(s.storage_key));
      lines.push(`file '${f.replace(/\\/g, "/").replace(/'/g, "'\\''")}'`);
    }
    const list = join(work, "lista.txt");
    await writeFile(list, lines.join("\n"));
    const out = join(work, "corte.mp4");
    await run(d.ffmpegPath ?? "ffmpeg", [
      "-v", "error", "-y",
      "-f", "concat", "-safe", "0", "-i", list,
      "-ss", ((from - first.s) / 1000).toFixed(3), "-t", (available / 1000).toFixed(3),
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", out,
    ]);
    const probe = JSON.parse(
      (
        await run("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:format=duration", "-of", "json", out])
      ).stdout,
    ) as { streams: { width: number; height: number }[]; format: { duration: string } };
    const durationMs = Math.round(Number(probe.format.duration) * 1000);
    const { width, height } = probe.streams[0] as { width: number; height: number };
    const body = await readFile(out);

    const assetId = randomUUID();
    const projectId = randomUUID();
    const storageKey = `cuts/${m.user_id}/${assetId}.mp4`;
    await d.s3.put(storageKey, body);

    const doc = {
      ...buildProjectFromMoment(
        { id: momentId, monitorId: m.monitor_id, channel: m.channel_login, channelId: m.channel_id, reason: m.reason, score: m.score, signals: m.signals },
        {
          id: assetId, storageKey, durationMs, width, height,
          marginBeforeMs: Math.max(0, start - from),
          marginAfterMs: Math.max(0, to - end),
        },
        { aspect: m.aspect, padBeforeMs: m.pad_before_ms, padAfterMs: m.pad_after_ms },
        () => new Date(now),
      ),
      id: projectId,
    };

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`cut:${momentId}`]);
      const again = await existingResult(client, momentId);
      if (again) {
        await client.query("ROLLBACK");
        await d.s3.remove(storageKey);
        return again;
      }
      await client.query(
        `INSERT INTO assets (id, user_id, kind, origin, storage_key, size_bytes, duration_ms, expires_at)
         VALUES ($1,$2,'video','live_buffer',$3,$4,$5,to_timestamp($6::double precision / 1000))`,
        [assetId, m.user_id, storageKey, body.length, durationMs, now + d.pendingTtlH * 3600_000],
      );
      await client.query(
        `INSERT INTO projects (id, user_id, moment_id, title, schema_version, revision, doc) VALUES ($1,$2,$3,$4,'1.0.0',1,$5)`,
        [projectId, m.user_id, momentId, `${m.channel_login} · ${m.reason}`, JSON.stringify(doc)],
      );
      await client.query("UPDATE assets SET project_id = $2 WHERE id = $1", [assetId, projectId]);
      if (gapMs > 0) {
        await client.query("UPDATE moments SET signals = signals || $2::jsonb WHERE id = $1", [momentId, JSON.stringify({ gapMs })]);
      }
      const price = priceOf("vps", "cut_second");
      await recordCost(client, {
        provider: "vps", service: "cut_second", unit: price.unit, units: durationMs / 1000, unitCostUsd: price.unitCostUsd,
        userId: m.user_id, monitorId: m.monitor_id, idempotencyKey: `cut:${momentId}`,
      });
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => undefined);
      await d.s3.remove(storageKey).catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
    return { assetId, projectId };
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

async function existingResult(db: { query: Pool["query"] }, momentId: string): Promise<{ assetId: string; projectId: string } | null> {
  const r = (
    await db.query(
      `SELECT p.id AS project_id, a.id AS asset_id FROM projects p JOIN assets a ON a.project_id = p.id
       WHERE p.moment_id = $1 ORDER BY p.created_at LIMIT 1`,
      [momentId],
    )
  ).rows[0];
  return r ? { assetId: r.asset_id, projectId: r.project_id } : null;
}