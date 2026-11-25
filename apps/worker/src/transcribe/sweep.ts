import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Pool } from "pg";
import type { S3Like } from "@alx/storage";
import { summarize, type WhisperSegment } from "./summary";

export type TranscribeResult = { file: string; segments?: WhisperSegment[]; error?: string };
export type TranscribeFn = (files: string[]) => Promise<TranscribeResult[]>;

export type TranscribeDeps = {
  pool: Pool;
  s3: S3Like;
  transcribe: TranscribeFn;
  model: string;
  now: () => number;
  /** Quantos cortes por rodada (os mais novos primeiro). */
  limit?: number;
  maxAgeDays?: number;
  log?: (line: string) => void;
};

/**
 * Experimento Whisper: transcreve os cortes já prontos e guarda um resumo em moments.signals.transcript (só como sinal para a
 * detecção, nunca como legenda). Um lote por rodada, na ordem do mais novo para o mais velho. Falha de um corte fica registrada
 * (failed) para não repetir para sempre; se o Whisper nem sobe, nada é marcado e a próxima rodada tenta de novo.
 * Devolve quantos cortes receberam texto.
 */
export async function transcribePending(d: TranscribeDeps): Promise<number> {
  const picked: { id: string; storage_key: string }[] = (
    await d.pool.query(
      `SELECT m.id, v.storage_key
       FROM moments m
       JOIN LATERAL (
         SELECT a.storage_key FROM projects p JOIN assets a ON a.project_id = p.id AND a.kind = 'video' AND a.deleted_at IS NULL
         WHERE p.moment_id = m.id AND p.deleted_at IS NULL ORDER BY a.created_at DESC LIMIT 1
       ) v ON true
       WHERE m.deleted_at IS NULL AND NOT (m.signals ? 'transcript')
         AND m.created_at > to_timestamp($1::double precision / 1000) - make_interval(days => $2::int)
       ORDER BY m.created_at DESC LIMIT $3`,
      [d.now(), d.maxAgeDays ?? 7, d.limit ?? 3],
    )
  ).rows;
  if (!picked.length) return 0;

  const work = await mkdtemp(join(tmpdir(), "alx-whisper-"));
  try {
    const files = new Map<string, string>(); // arquivo local -> id do momento
    for (const r of picked) {
      const f = join(work, `${r.id}.mp4`);
      try {
        await writeFile(f, await d.s3.get(r.storage_key));
        files.set(f, r.id);
      } catch (err) {
        d.log?.(`corte ${r.id}: não consegui baixar (${(err as Error).message})`);
      }
    }
    if (!files.size) return 0;
    let results: TranscribeResult[];
    try {
      results = await d.transcribe([...files.keys()]);
    } catch (err) {
      d.log?.(`o Whisper não rodou agora: ${(err as Error).message}`);
      return 0;
    }
    const at = new Date(d.now()).toISOString();
    let n = 0;
    for (const res of results) {
      const id = files.get(res.file);
      if (!id) continue;
      const transcript = res.segments
        ? { ...summarize(res.segments), model: d.model, at }
        : { failed: true, error: res.error ?? "sem resultado", model: d.model, at };
      await d.pool.query("UPDATE moments SET signals = signals || jsonb_build_object('transcript', $2::jsonb) WHERE id = $1", [id, JSON.stringify(transcript)]);
      if (res.segments) n++;
    }
    return n;
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}
