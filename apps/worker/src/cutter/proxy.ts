import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

/**
 * Cópia leve do vídeo para a prévia do editor: no máximo 720p e 30 quadros/s, com quadro-chave por segundo.
 * O vídeo do corte (muitas vezes 1080p60) é pesado de decodificar no navegador; o render final continua no original.
 */
export async function makeProxy(inFile: string, outFile: string, ffmpegPath = "ffmpeg"): Promise<void> {
  await run(ffmpegPath, [
    "-v", "error", "-y", "-i", inFile,
    // só reduz (nunca amplia): lado menor limitado a 720, em qualquer orientação
    "-vf", "scale='if(gt(min(iw,ih),720),if(gt(iw,ih),-2,720),iw)':'if(gt(min(iw,ih),720),if(gt(iw,ih),720,-2),ih)',fps=fps=30:round=down",
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "26", "-pix_fmt", "yuv420p", "-force_key_frames", "expr:gte(t,n_forced*1)",
    "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", outFile,
  ]);
}
