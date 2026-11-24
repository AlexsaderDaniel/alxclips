import { execFile } from "node:child_process";

export type Volume = { meanDb: number; maxDb: number };

const parse = (s: string): number => (s === "-inf" ? -91 : Number(s));

/** Volume médio e pico (dB) do áudio de um arquivo; null se não há áudio ou a medição falhou. */
export function measureVolume(file: string, ffmpegPath = "ffmpeg"): Promise<Volume | null> {
  return new Promise((resolve) => {
    execFile(ffmpegPath, ["-hide_banner", "-nostats", "-i", file, "-vn", "-af", "volumedetect", "-f", "null", "-"], { timeout: 20_000 }, (_err, _out, stderr) => {
      const mean = /mean_volume:\s*(-?[0-9.]+|-inf) dB/.exec(String(stderr));
      const max = /max_volume:\s*(-?[0-9.]+|-inf) dB/.exec(String(stderr));
      if (!mean || !max) return resolve(null);
      const v = { meanDb: parse(mean[1] as string), maxDb: parse(max[1] as string) };
      resolve(Number.isFinite(v.meanDb) && Number.isFinite(v.maxDb) ? v : null);
    });
  });
}
