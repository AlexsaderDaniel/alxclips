import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Pool } from "pg";
import type { S3Like } from "@alx/storage";
import { measureVolume } from "./volume";

export type RecorderDeps = {
  pool: Pool;
  s3: S3Like;
  /** Entrada do ffmpeg: uma URL/arquivo, ou a lista completa de argumentos de entrada (ex.: ["-re", "-i", arq]). */
  source: (monitor: { id: string; channelLogin: string }) => Promise<string | string[]>;
  ttlMin: number;
  now: () => number;
  segmentSec?: number;
  ffmpegPath?: string;
  /** Ajuste fino entre o relógio do vídeo e o do chat (a calibrar na primeira live real). */
  anchorOffsetMs?: number;
  log?: (line: string) => void;
  /** Chamado a cada segmento gravado, com o volume médio (dB) medido nele; null quando o segmento não tem áudio. */
  onSegment?: (s: { startTs: number; endTs: number; meanDb: number | null; maxDb: number | null }) => void;
};

export type RecorderHandle = {
  /** Pede ao ffmpeg que feche o segmento atual e termine. */
  stop(): Promise<void>;
  /** Resolve quando a gravação acabou e tudo foi para o S3; rejeita se o ffmpeg falhou. */
  finished: Promise<void>;
};

/** Grava a live em segmentos (cópia de fluxo, sem recodificar) e os envia ao S3 com validade curta. */
export class BufferRecorder {
  constructor(private d: RecorderDeps) {}

  async start(monitorId: string, channelLogin = ""): Promise<RecorderHandle> {
    const d = this.d;
    const log = d.log ?? (() => undefined);
    const input = await d.source({ id: monitorId, channelLogin });
    const inputArgs = typeof input === "string" ? ["-i", input] : input;
    const dir = await mkdtemp(join(tmpdir(), "alx-buf-"));
    const csv = join(dir, "lista.csv");
    const recStart = d.now() + (d.anchorOffsetMs ?? 0);

    const args = [
      "-hide_banner", "-loglevel", "error",
      ...inputArgs,
      "-c", "copy",
      "-f", "segment", "-segment_time", String(d.segmentSec ?? 4), "-segment_format", "mpegts", "-reset_timestamps", "1",
      "-segment_list", csv, "-segment_list_type", "csv", "-segment_list_flags", "+live",
      join(dir, "seg_%05d.ts"),
    ];
    const proc = spawn(d.ffmpegPath ?? "ffmpeg", args, { stdio: ["pipe", "ignore", "pipe"] });
    let stderr = "";
    proc.stderr.on("data", (b: Buffer) => {
      stderr = (stderr + b.toString()).slice(-2000);
    });

    let processed = 0;
    let origin: number | null = null;
    let chain: Promise<void> = Promise.resolve();

    const ingest = async () => {
      let text = "";
      try {
        text = await readFile(csv, "utf8");
      } catch {
        return; // ainda não existe
      }
      const lines = text.split(/\r?\n/).filter(Boolean);
      while (processed < lines.length) {
        const [file, startS, endS] = (lines[processed] as string).split(",");
        if (!file || startS === undefined || endS === undefined) break;
        const start = Number(startS);
        const end = Number(endS);
        origin ??= start;
        const body = await readFile(join(dir, file));
        const vol = await measureVolume(join(dir, file), d.ffmpegPath);
        const segStart = recStart + (start - origin) * 1000;
        const segEnd = recStart + (end - origin) * 1000;
        const key = `buffer/${monitorId}/${String(processed).padStart(6, "0")}-${Math.round(recStart)}.ts`;
        await d.s3.put(key, body);
        await d.pool.query(
          `INSERT INTO buffer_segments (monitor_id, storage_key, start_ts, end_ts, expires_at, mean_volume_db, max_volume_db)
           VALUES ($1, $2, to_timestamp($3::double precision / 1000), to_timestamp($4::double precision / 1000),
                   to_timestamp($5::double precision / 1000), $6, $7)`,
          [monitorId, key, segStart, segEnd, d.now() + d.ttlMin * 60_000, vol?.meanDb ?? null, vol?.maxDb ?? null],
        );
        d.onSegment?.({ startTs: segStart, endTs: segEnd, meanDb: vol?.meanDb ?? null, maxDb: vol?.maxDb ?? null });
        await rm(join(dir, file), { force: true });
        processed++;
      }
    };
    const enqueue = () => {
      chain = chain.then(ingest).catch((err) => log(`gravador: ${(err as Error).message}`));
      return chain;
    };
    const timer = setInterval(enqueue, 500);

    let stopping = false;
    const exited = new Promise<number | null>((res) => proc.on("exit", (code) => res(code)));
    proc.on("error", () => undefined);

    const finished = (async () => {
      const code = await exited;
      clearInterval(timer);
      await enqueue();
      await rm(dir, { recursive: true, force: true });
      if (code !== 0 && !stopping) {
        throw new Error(`ffmpeg saiu com código ${code}: ${stderr.trim().split("\n").slice(-3).join(" | ")}`);
      }
    })();
    finished.catch(() => undefined);

    return {
      async stop() {
        if (stopping) return;
        stopping = true;
        try {
          proc.stdin.write("q\n");
        } catch {
          // já terminou
        }
        const killer = setTimeout(() => proc.kill("SIGKILL"), 5000);
        await exited;
        clearTimeout(killer);
      },
      finished,
    };
  }
}