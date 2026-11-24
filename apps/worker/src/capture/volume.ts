import { execFile } from "node:child_process";

/** Volume médio (dB) do áudio de um arquivo; `null` se não há áudio ou a medição falhou. */
export function measureMeanDb(file: string, ffmpegPath = "ffmpeg"): Promise<number | null> {
  return new Promise((resolve) => {
    execFile(ffmpegPath, ["-hide_banner", "-nostats", "-i", file, "-vn", "-af", "volumedetect", "-f", "null", "-"], { timeout: 20_000 }, (_err, _out, stderr) => {
      const m = /mean_volume:\s*(-?[0-9.]+|-inf) dB/.exec(String(stderr));
      if (!m) return resolve(null);
      const v = m[1] === "-inf" ? -91 : Number(m[1]);
      resolve(Number.isFinite(v) ? v : null);
    });
  });
}
