import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

/** Miniatura JPEG (640 de largura) de um vídeo ou imagem enviados pela pessoa; o worker só faz a dos cortes. Falha = lança. */
export async function makeThumb(bytes: Buffer, kind: "video" | "image"): Promise<Buffer> {
  const dir = await mkdtemp(join(tmpdir(), "alx-thumb-"));
  try {
    const inp = join(dir, "in.bin");
    const out = join(dir, "out.jpg");
    await writeFile(inp, bytes);
    const vf = "scale=640:-2";
    // vídeo: tenta o instante de 1 s; se for mais curto, o primeiro quadro
    for (const ss of kind === "video" ? ["1", "0"] : ["0"]) {
      try {
        await run("ffmpeg", ["-v", "error", "-ss", ss, "-i", inp, "-frames:v", "1", "-vf", vf, "-q:v", "4", "-y", out], { timeout: 30_000 });
        return await readFile(out);
      } catch {
        /* tenta o próximo instante */
      }
    }
    throw new Error("não foi possível gerar a miniatura");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
