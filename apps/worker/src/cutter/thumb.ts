import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

/** Extrai um quadro de `videoPath` no segundo `atSec` como JPEG (largura 360, boa para cartões). */
export async function extractThumb(videoPath: string, atSec: number, outPath: string, ffmpegPath = "ffmpeg"): Promise<void> {
  await run(ffmpegPath, ["-v", "error", "-y", "-ss", Math.max(0, atSec).toFixed(3), "-i", videoPath, "-frames:v", "1", "-vf", "scale=360:-2", "-q:v", "4", outPath]);
}
