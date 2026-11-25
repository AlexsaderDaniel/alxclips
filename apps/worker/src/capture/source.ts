import { execFile, spawn } from "node:child_process";
import type { PipeFeed } from "./recorder";

type Run = (bin: string, args: string[]) => Promise<string>;

const defaultRun: Run = (bin, args) =>
  new Promise((resolve, reject) => {
    execFile(bin, args, { timeout: 30_000 }, (err, stdout, stderr) => {
      if (err) reject(Object.assign(err, { message: `${err.message}\n${stderr ?? ""}`.trim() }));
      else resolve(stdout);
    });
  });

/**
 * Fonte do modo B (a que o gravador usa): o próprio streamlink baixa a live e entrega o vídeo por tubo ao ffmpeg.
 * O ffmpeg lendo a URL HLS sozinho perdia trechos de 2 s de vez em quando ("skipping N segments ahead, expired from playlists"),
 * o que virava saltos nos cortes; o streamlink baixa os pedaços em paralelo e não perde (150 s de teste, 0 buracos contra 5).
 */
export function streamlinkPipeSource(o: { spawn?: typeof spawn; bin?: string } = {}) {
  const sp = o.spawn ?? spawn;
  const bin = o.bin ?? process.env.STREAMLINK_BIN ?? "streamlink";
  return async (monitor: { id: string; channelLogin: string }): Promise<{ pipe: PipeFeed }> => {
    if (!/^[a-z0-9_]{4,25}$/i.test(monitor.channelLogin)) throw new Error(`Login de canal inválido: ${monitor.channelLogin}`);
    const proc = sp(bin, ["-O", "--loglevel", "error", `https://twitch.tv/${monitor.channelLogin.toLowerCase()}`, "best"], { stdio: ["ignore", "pipe", "pipe"] });
    let stderr = "";
    proc.stderr?.on("data", (b: Buffer) => (stderr = (stderr + b.toString()).slice(-500)));
    const exited = new Promise<string | null>((resolve) => {
      proc.on("error", (err) =>
        resolve((err as { code?: string }).code === "ENOENT" ? "streamlink não encontrado. Instale com: pip install streamlink (ou defina STREAMLINK_BIN)." : err.message),
      );
      proc.on("exit", (code) => resolve(code === 0 || code === null ? null : stderr.trim().split(/\r?\n/).pop() || `streamlink saiu com código ${code}`));
    });
    return { pipe: { stdout: proc.stdout!, kill: () => void proc.kill(), exited } };
  };
}

/**
 * Fonte do modo B (antiga, por URL): usa o streamlink (código aberto) só para descobrir a URL HLS da live;
 * o ffmpeg lê essa URL e grava em cópia de fluxo.
 */
export function streamlinkSource(o: { run?: Run; bin?: string } = {}) {
  const run = o.run ?? defaultRun;
  const bin = o.bin ?? process.env.STREAMLINK_BIN ?? "streamlink";
  return async (monitor: { id: string; channelLogin: string }): Promise<string[]> => {
    if (!/^[a-z0-9_]{4,25}$/i.test(monitor.channelLogin)) throw new Error(`Login de canal inválido: ${monitor.channelLogin}`);
    let out: string;
    try {
      out = await run(bin, ["--stream-url", `https://twitch.tv/${monitor.channelLogin.toLowerCase()}`, "best"]);
    } catch (err) {
      if ((err as { code?: string }).code === "ENOENT") {
        throw new Error("streamlink não encontrado. Instale com: pip install streamlink (ou defina STREAMLINK_BIN).");
      }
      throw new Error(`Não consegui obter o vídeo da live (canal sem transmissão?): ${(err as Error).message}`);
    }
    const url = out.trim().split(/\r?\n/).pop() ?? "";
    if (!/^https?:\/\//.test(url)) throw new Error(`streamlink não devolveu uma URL válida: ${url.slice(0, 80)}`);
    return ["-live_start_index", "-1", "-i", url];
  };
}