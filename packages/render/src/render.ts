import { execFile, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import type { Project } from "@alx/project";
import { buildFfmpegPlan, type PlanOptions } from "./plan";

const run = promisify(execFile);

export class AssetFileMissingError extends Error {
  constructor(public assetId: string, public path: string) {
    super(`O arquivo do asset "${assetId}" não foi encontrado (${path}).`);
    this.name = "AssetFileMissingError";
  }
}

async function hasAudioStream(file: string): Promise<boolean> {
  const out = await run("ffprobe", ["-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", file]);
  return out.stdout.trim().length > 0;
}

export type RenderOptions = PlanOptions & {
  signal?: AbortSignal;
  onProgress?: (pct: number) => void;
  ffmpegPath?: string;
};

/** Renderiza o projeto v1 em MP4 (H.264 + AAC) com o ffmpeg. */
export async function renderProject(
  doc: Project,
  resolve: (assetId: string) => string,
  outPath: string,
  o: RenderOptions = {},
): Promise<{ durationMs: number }> {
  // confere os arquivos e corrige hasAudio olhando o que há de fato em cada um
  const used = new Set(doc.tracks.flatMap((t) => t.clips).flatMap((c) => (c.type === "media" ? [c.assetId] : [])));
  const audio = new Map<string, boolean>();
  for (const id of used) {
    const p = resolve(id);
    if (!existsSync(p)) throw new AssetFileMissingError(id, p);
    audio.set(id, await hasAudioStream(p));
  }
  const patched: Project = { ...doc, assets: doc.assets.map((a) => (audio.has(a.id) && a.kind !== "image" ? { ...a, hasAudio: audio.get(a.id) } : a)) };

  const work = await mkdtemp(join(tmpdir(), "alx-render-"));
  try {
    const plan = buildFfmpegPlan(patched, resolve, { fontPath: o.fontPath, workDir: work, quality: o.quality });
    for (const [name, text] of Object.entries(plan.textFiles)) await writeFile(join(work, name), text, "utf8");

    await new Promise<void>((done, fail) => {
      const proc = spawn(/* turbopackIgnore: true */ o.ffmpegPath ?? "ffmpeg", [...plan.args, "-progress", "pipe:1", "-nostats", outPath], { stdio: ["ignore", "pipe", "pipe"] });
      let stderr = "";
      let buf = "";
      proc.stderr.on("data", (b: Buffer) => (stderr = (stderr + b.toString()).slice(-4000)));
      proc.stdout.on("data", (b: Buffer) => {
        buf += b.toString();
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const l of lines) {
          const m = /^out_time_us=(\d+)/.exec(l);
          if (m) o.onProgress?.(Math.min(100, Math.round((Number(m[1]) / 1000 / plan.durationMs) * 100)));
        }
      });
      let aborted = false;
      const onAbort = () => {
        aborted = true;
        proc.kill("SIGKILL");
      };
      if (o.signal?.aborted) onAbort();
      o.signal?.addEventListener("abort", onAbort, { once: true });
      proc.on("error", fail);
      proc.on("close", (code) => {
        o.signal?.removeEventListener("abort", onAbort);
        if (aborted) fail(new Error("Render cancelado."));
        else if (code !== 0) fail(new Error(`ffmpeg falhou (código ${code}): ${stderr.trim().split("\n").slice(-4).join(" | ")}`));
        else done();
      });
    }).catch(async (err) => {
      await rm(outPath, { force: true });
      throw err;
    });
    o.onProgress?.(100);
    return { durationMs: plan.durationMs };
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}
