import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);
const FLOOR_DB = -90;

/**
 * Volume (RMS em dB) de cada segundo do arquivo, para o gráfico de pico das ordens que não vêm do chat. Silêncio total vira -90 dB.
 * Sem áudio, arquivo ruim ou ffmpeg fora do ar: lista vazia (o gráfico some, nada quebra).
 */
export async function loudnessPerSecond(file: string, ffmpegPath = "ffmpeg"): Promise<number[]> {
  try {
    const { stdout } = await run(
      ffmpegPath,
      [
        "-v", "error", "-nostdin", "-i", file, "-vn",
        "-af", "aresample=16000,asetnsamples=n=16000:p=0,astats=metadata=1:reset=1,ametadata=print:key=lavfi.astats.Overall.RMS_level:file=-",
        "-f", "null", "-",
      ],
      { maxBuffer: 8 * 1024 * 1024 },
    );
    return [...stdout.matchAll(/RMS_level=(-?inf|-?[\d.]+)/g)].map((m) => {
      const v = Number(m[1]);
      return Number.isFinite(v) ? Math.max(FLOOR_DB, Math.round(v * 10) / 10) : FLOOR_DB;
    });
  } catch {
    return [];
  }
}
