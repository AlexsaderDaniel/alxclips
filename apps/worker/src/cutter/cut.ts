import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import type { Pool } from "pg";
import { proxyKey, thumbKey, type S3Like } from "@alx/storage";
import { makeProxy } from "./proxy";
import { extractThumb } from "./thumb";
import { loudnessPerSecond } from "./loudness";
import { existingCut, persistCut, probeVideo } from "./persist";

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
      `SELECT m.id, m.monitor_id, m.score::float AS score, m.reason, m.signals, m.deleted_at,
              floor(extract(epoch FROM m.start_ts) * 1000)::bigint AS s, floor(extract(epoch FROM m.end_ts) * 1000)::bigint AS e,
              mo.user_id, mo.channel_id, mo.channel_login,
              p.aspect, p.pad_before_ms, p.pad_after_ms
       FROM moments m JOIN monitors mo ON mo.id = m.monitor_id JOIN cut_profiles p ON p.id = mo.profile_id
       WHERE m.id = $1`,
      [momentId],
    )
  ).rows[0];
  if (!m) throw new Error(`Momento ${momentId} não existe`);

  if (m.deleted_at) return { expired: true }; // excluído antes de o corte ficar pronto: não recria projeto
  const done = await existingCut(pool, momentId);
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
      // quadro-chave a cada 1 s: o editor decodifica a partir do último, e com o intervalo padrão (~8 s) a prévia trava ao pular e arrastar
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-force_key_frames", "expr:gte(t,n_forced*1)",
      "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", out,
    ]);
    const video = await probeVideo(out);
    const body = await readFile(out);
    const marginBeforeMs = Math.max(0, start - from);
    const result = await persistCut({
      pool, s3: d.s3, now, pendingTtlH: d.pendingTtlH, momentId,
      monitor: { id: m.monitor_id, userId: m.user_id, channelId: m.channel_id, channelLogin: m.channel_login },
      moment: { reason: m.reason, score: m.score, signals: m.signals },
      profile: { aspect: m.aspect, padBeforeMs: m.pad_before_ms, padAfterMs: m.pad_after_ms },
      body, video, origin: "live_buffer",
      marginBeforeMs,
      marginAfterMs: Math.max(0, to - end),
      gapMs, costSeconds: video.durationMs / 1000,
    });
    // volume de cada segundo: é o gráfico de pico dos cortes que não vêm do chat; sem ele a faixa de ajuste fica sem desenho
    const volumeDb = await loudnessPerSecond(out, d.ffmpegPath);
    if (volumeDb.length) await pool.query("UPDATE moments SET signals = signals || jsonb_build_object('volumeDb', $2::jsonb) WHERE id = $1", [momentId, JSON.stringify(volumeDb)]);
    // miniatura do meio do trecho principal; sem ela o cartão cai no degradê, então não derruba o corte
    try {
      const jpg = join(work, "thumb.jpg");
      await extractThumb(out, (marginBeforeMs + (end - start) / 2) / 1000, jpg, d.ffmpegPath);
      await d.s3.put(thumbKey(result.assetId), await readFile(jpg));
    } catch {
      /* sem miniatura */
    }
    // cópia leve para a prévia do editor; se falhar, o editor usa o original (mais pesado, mas funciona)
    try {
      const proxy = join(work, "proxy.mp4");
      await makeProxy(out, proxy, d.ffmpegPath);
      await d.s3.put(proxyKey(result.assetId), await readFile(proxy));
    } catch {
      /* sem proxy */
    }
    return result;
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}
