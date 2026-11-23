import { execFile } from "node:child_process";

type Run = (bin: string, args: string[]) => Promise<string>;

const defaultRun: Run = (bin, args) =>
  new Promise((resolve, reject) => {
    execFile(bin, args, { timeout: 30_000 }, (err, stdout, stderr) => {
      if (err) reject(Object.assign(err, { message: `${err.message}\n${stderr ?? ""}`.trim() }));
      else resolve(stdout);
    });
  });

/**
 * Fonte do modo B: usa o streamlink (código aberto) só para descobrir a URL HLS da live;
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