import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Pool } from "pg";
import type { S3Like } from "@alx/storage";
import { HelixError, type Helix } from "@alx/twitch";
import { existingCut, persistCut, probeVideo } from "../cutter/persist";

export type OfficialHelix = Pick<Helix, "createClip" | "getClip" | "getClipDownload">;
export type OfficialDeps = {
  pool: Pool;
  s3: S3Like;
  /** Cliente da Twitch com o token do dono do canal. */
  helixFor: (userId: string) => OfficialHelix;
  fetchFn?: typeof fetch;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
  pendingTtlH: number;
};
export type OfficialResult =
  | { assetId: string; projectId: string }
  | { error: "clips_desativados" | "clip_nao_criado" | "sem_url" | "sem_permissao" };

const WAIT_CLIP_MS = 60_000;
const POLL_MS = 2000;

/** Modo A: cria o clipe oficial logo depois do pico, baixa o arquivo e monta o projeto (só no canal do próprio usuário). */
export async function cutOfficial(d: OfficialDeps, momentId: string): Promise<OfficialResult> {
  const m = (
    await d.pool.query(
      `SELECT m.id, m.monitor_id, m.score::float AS score, m.reason, m.signals,
              mo.user_id, mo.channel_id, mo.channel_login,
              p.aspect, p.pad_before_ms, p.pad_after_ms, p.max_duration_ms,
              u.twitch_user_id, c.own_channel_id, c.can_download_clips
       FROM moments m
       JOIN monitors mo ON mo.id = m.monitor_id
       JOIN cut_profiles p ON p.id = mo.profile_id
       JOIN users u ON u.id = mo.user_id
       LEFT JOIN twitch_connections c ON c.user_id = mo.user_id
       WHERE m.id = $1`,
      [momentId],
    )
  ).rows[0];
  if (!m) throw new Error(`Momento ${momentId} não existe`);

  const done = await existingCut(d.pool, momentId);
  if (done) return done;

  if (!m.can_download_clips || m.own_channel_id !== m.channel_id) return { error: "sem_permissao" };

  const helix = d.helixFor(m.user_id);
  const durationSec = Math.min(60, Math.max(5, m.max_duration_ms / 1000));

  let clipId: string;
  try {
    clipId = (await helix.createClip(m.channel_id, durationSec)).clipId;
  } catch (err) {
    if (err instanceof HelixError && err.status === 403) return { error: "clips_desativados" };
    return { error: "clip_nao_criado" };
  }
  await d.pool.query("UPDATE moments SET twitch_clip_id = $2 WHERE id = $1", [momentId, clipId]);

  const t0 = d.now();
  let clip: { id: string; duration: number } | null = null;
  while (!clip && d.now() - t0 < WAIT_CLIP_MS) {
    clip = await helix.getClip(clipId).catch(() => null);
    if (!clip) await d.sleep(POLL_MS);
  }
  if (!clip) return { error: "clip_nao_criado" };

  let urls: { landscapeUrl: string | null; portraitUrl: string | null } | null;
  try {
    urls = await helix.getClipDownload(m.twitch_user_id, m.channel_id, clipId);
  } catch (err) {
    if (err instanceof HelixError && err.status === 403) return { error: "sem_permissao" };
    return { error: "sem_url" };
  }
  if (!urls?.landscapeUrl) return { error: "sem_url" };

  // o link é temporário: baixa na hora
  const res = await (d.fetchFn ?? fetch)(urls.landscapeUrl).catch(() => null);
  if (!res || !res.ok) return { error: "sem_url" };
  const body = Buffer.from(await res.arrayBuffer());

  const work = await mkdtemp(join(tmpdir(), "alx-clip-"));
  try {
    const file = join(work, "clipe.mp4");
    await writeFile(file, body);
    const video = await probeVideo(file);
    return await persistCut({
      pool: d.pool, s3: d.s3, now: d.now(), pendingTtlH: d.pendingTtlH, momentId,
      monitor: { id: m.monitor_id, userId: m.user_id, channelId: m.channel_id, channelLogin: m.channel_login },
      moment: { reason: m.reason, score: m.score, signals: m.signals },
      profile: { aspect: m.aspect, padBeforeMs: m.pad_before_ms, padAfterMs: m.pad_after_ms },
      body, video, origin: "twitch_clip", clipId, marginBeforeMs: 0, marginAfterMs: 0,
    });
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}