import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { promisify } from "node:util";
import type { Pool } from "pg";
import { priceOf, recordCost } from "@alx/costs";
import { applyFraming, parseFraming } from "@alx/project";
import type { S3Like } from "@alx/storage";
import { buildProjectFromMoment } from "./project-from-moment";

const run = promisify(execFile);

export async function probeVideo(file: string): Promise<{ durationMs: number; width: number; height: number }> {
  const out = await run("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:format=duration", "-of", "json", file]);
  const p = JSON.parse(out.stdout) as { streams: { width: number; height: number }[]; format: { duration: string } };
  const s = p.streams[0] as { width: number; height: number };
  return { durationMs: Math.round(Number(p.format.duration) * 1000), width: s.width, height: s.height };
}

export type ExistingCut = { assetId: string; projectId: string };

export async function existingCut(db: Pick<Pool, "query">, momentId: string): Promise<ExistingCut | null> {
  const r = (
    await db.query(
      `SELECT p.id AS project_id, a.id AS asset_id FROM projects p JOIN assets a ON a.project_id = p.id
       WHERE p.moment_id = $1 ORDER BY p.created_at LIMIT 1`,
      [momentId],
    )
  ).rows[0];
  return r ? { assetId: r.asset_id, projectId: r.project_id } : null;
}

export type PersistArgs = {
  pool: Pool;
  s3: S3Like;
  now: number;
  pendingTtlH: number;
  momentId: string;
  monitor: { id: string; userId: string; channelId: string; channelLogin: string };
  moment: { reason: string; score: number; signals: object };
  profile: { aspect: "9:16" | "16:9"; padBeforeMs: number; padAfterMs: number };
  body: Buffer;
  video: { durationMs: number; width: number; height: number };
  origin: "live_buffer" | "twitch_clip";
  clipId?: string;
  marginBeforeMs: number;
  marginAfterMs: number;
  gapMs?: number;
  /** Segundos cobrados no livro de custos (cut_second); omitido = sem custo próprio. */
  costSeconds?: number;
};

/** Guarda o arquivo cortado no S3 e cria asset + projeto + custo numa transação (idempotente por momento). */
export async function persistCut(a: PersistArgs): Promise<ExistingCut> {
  const assetId = randomUUID();
  const projectId = randomUUID();
  const storageKey = `cuts/${a.monitor.userId}/${assetId}.mp4`;
  await a.s3.put(storageKey, a.body);

  const built = buildProjectFromMoment(
    { id: a.momentId, monitorId: a.monitor.id, channel: a.monitor.channelLogin, channelId: a.monitor.channelId, ...a.moment },
    {
      id: assetId, storageKey, ...a.video, marginBeforeMs: a.marginBeforeMs, marginAfterMs: a.marginAfterMs,
      origin: a.origin, clipId: a.clipId,
    },
    a.profile,
    () => new Date(a.now),
  );
  // câmera já marcada para este canal: o corte vertical nasce enquadrado
  const saved = (await a.pool.query("SELECT framing FROM channel_framing WHERE user_id = $1 AND channel_login = $2", [a.monitor.userId, a.monitor.channelLogin])).rows[0];
  const framing = saved ? parseFraming(saved.framing) : null;
  const doc = { ...(framing && a.profile.aspect === "9:16" ? applyFraming(built, "9:16", framing) : built), id: projectId };

  const client = await a.pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`cut:${a.momentId}`]);
    const again = await existingCut(client, a.momentId);
    if (again) {
      await client.query("ROLLBACK");
      await a.s3.remove(storageKey);
      return again;
    }
    await client.query(
      `INSERT INTO assets (id, user_id, kind, origin, storage_key, size_bytes, duration_ms, expires_at)
       VALUES ($1,$2,'video',$3,$4,$5,$6,to_timestamp($7::double precision / 1000))`,
      [assetId, a.monitor.userId, a.origin, storageKey, a.body.length, a.video.durationMs, a.now + a.pendingTtlH * 3600_000],
    );
    await client.query(
      `INSERT INTO projects (id, user_id, moment_id, title, schema_version, revision, doc) VALUES ($1,$2,$3,$4,'1.0.0',1,$5)`,
      [projectId, a.monitor.userId, a.momentId, `${a.monitor.channelLogin} · ${a.moment.reason}`, JSON.stringify(doc)],
    );
    await client.query("UPDATE assets SET project_id = $2 WHERE id = $1", [assetId, projectId]);
    // a versao 1 e o que a IA entregou: da para voltar a ela depois de editar
    await client.query("INSERT INTO project_versions (project_id, revision, schema_version, doc, created_by_kind) VALUES ($1,1,'1.0.0',$2,'ai')", [projectId, JSON.stringify(doc)]);
    if (a.gapMs && a.gapMs > 0) {
      await client.query("UPDATE moments SET signals = signals || $2::jsonb WHERE id = $1", [a.momentId, JSON.stringify({ gapMs: a.gapMs })]);
    }
    if (a.costSeconds !== undefined) {
      const price = priceOf("vps", "cut_second");
      await recordCost(client, {
        provider: "vps", service: "cut_second", unit: price.unit, units: a.costSeconds, unitCostUsd: price.unitCostUsd,
        userId: a.monitor.userId, monitorId: a.monitor.id, idempotencyKey: `cut:${a.momentId}`,
      });
    }
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    await a.s3.remove(storageKey).catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
  return { assetId, projectId };
}