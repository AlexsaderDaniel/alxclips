import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Pool } from "pg";
import type { HelixCore } from "@alx/twitch";

export type ReportRow = { momentId: string; link: string | null; score: number; reason: string; note?: "sem VOD" };

export function buildVodLink(videoId: string, offsetSec: number): string {
  const s = Math.max(0, Math.floor(offsetSec));
  return `https://www.twitch.tv/videos/${videoId}?t=${Math.floor(s / 3600)}h${Math.floor((s % 3600) / 60)}m${s % 60}s`;
}

/**
 * Lista os momentos de um monitor com o link do VOD no minuto do pico, para o clipador revisar sem captura de vídeo.
 * Só usa o VOD mais recente do canal se ele começou antes do momento (senão não é o VOD daquela live).
 */
export async function buildReport(
  pool: Pool,
  helix: HelixCore,
  monitorId: string,
  outDir = "reports",
): Promise<{ csvPath: string; rows: ReportRow[] }> {
  const mon = (await pool.query("SELECT channel_id FROM monitors WHERE id = $1", [monitorId])).rows[0];
  if (!mon) throw new Error(`Monitor ${monitorId} não encontrado`);
  const video = await helix.getLatestArchive(mon.channel_id);
  const moments = (
    await pool.query(
      `SELECT id, score, reason, floor(extract(epoch FROM peak_ts) * 1000)::bigint AS peak_ms
       FROM moments WHERE monitor_id = $1 ORDER BY peak_ts`,
      [monitorId],
    )
  ).rows;

  const rows: ReportRow[] = moments.map((m) => {
    const peakMs = Number(m.peak_ms);
    const usable = video !== null && video.createdAt <= peakMs;
    const base = { momentId: m.id as string, score: Number(m.score), reason: m.reason as string };
    return usable && video
      ? { ...base, link: buildVodLink(video.id, (peakMs - video.createdAt) / 1000) }
      : { ...base, link: null, note: "sem VOD" as const };
  });

  const lines = ["momentId,link,score,reason,veredito", ...rows.map((r) => `${r.momentId},${r.link ?? "sem VOD"},${r.score.toFixed(2)},${r.reason},`)];
  await mkdir(outDir, { recursive: true });
  const csvPath = path.join(outDir, `report-${monitorId}.csv`);
  await writeFile(csvPath, lines.join("\n") + "\n", "utf8");
  return { csvPath, rows };
}
