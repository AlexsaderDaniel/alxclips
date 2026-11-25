import { describe, expect, it } from "vitest";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { streamlinkPipeSource, streamlinkSource } from "../src/capture/source";

/** Processo falso: guarda os argumentos e deixa o teste escrever na saída, no erro e encerrar. */
function fakeSpawn() {
  const calls: { bin: string; args: string[] }[] = [];
  const proc = Object.assign(new EventEmitter(), { stdout: new PassThrough(), stderr: new PassThrough(), killed: false, kill() { this.killed = true; return true; } });
  const spawnFn = ((bin: string, args: string[]) => (calls.push({ bin, args }), proc)) as never;
  return { calls, proc, spawnFn };
}

describe("streamlinkPipeSource", () => {
  it("chama o streamlink com saída no tubo (-O), só erros no log e o canal em minúsculas", async () => {
    const f = fakeSpawn();
    const r = await streamlinkPipeSource({ spawn: f.spawnFn, bin: "sl" })({ id: "m", channelLogin: "Canal_X" });
    expect(f.calls).toEqual([{ bin: "sl", args: ["-O", "--loglevel", "error", "https://twitch.tv/canal_x", "best"] }]);
    expect(r.pipe.stdout).toBe(f.proc.stdout);
    r.pipe.kill();
    expect(f.proc.killed).toBe(true);
  });

  it("exited: null quando termina bem; a última linha do erro quando falha; mensagem clara se não achar o streamlink", async () => {
    const ok = fakeSpawn();
    const a = (await streamlinkPipeSource({ spawn: ok.spawnFn })({ id: "m", channelLogin: "canal_x" })).pipe.exited;
    ok.proc.emit("exit", 0);
    expect(await a).toBeNull();

    const bad = fakeSpawn();
    const b = (await streamlinkPipeSource({ spawn: bad.spawnFn })({ id: "m", channelLogin: "canal_x" })).pipe.exited;
    bad.proc.stderr.write("error: No playable streams found on this URL\n");
    await new Promise((r) => setTimeout(r, 10));
    bad.proc.emit("exit", 1);
    expect(await b).toMatch(/No playable streams/);

    const none = fakeSpawn();
    const c = (await streamlinkPipeSource({ spawn: none.spawnFn })({ id: "m", channelLogin: "canal_x" })).pipe.exited;
    none.proc.emit("error", Object.assign(new Error("spawn ENOENT"), { code: "ENOENT" }));
    expect(await c).toMatch(/pip install streamlink/);
  });

  it("recusa login inválido sem abrir processo", async () => {
    const f = fakeSpawn();
    await expect(streamlinkPipeSource({ spawn: f.spawnFn })({ id: "m", channelLogin: "a b; rm -rf" })).rejects.toThrow(/inválido/i);
    expect(f.calls).toHaveLength(0);
  });
});

describe("streamlinkSource", () => {
  it("pergunta a URL HLS ao streamlink e monta a entrada do ffmpeg perto da borda ao vivo", async () => {
    const calls: string[][] = [];
    const run = async (bin: string, args: string[]) => {
      calls.push([bin, ...args]);
      return "https://hls.exemplo/live.m3u8\n";
    };
    const src = streamlinkSource({ run, bin: "streamlink" });
    expect(await src({ id: "m1", channelLogin: "canal_x" })).toEqual(["-live_start_index", "-1", "-i", "https://hls.exemplo/live.m3u8"]);
    expect(calls).toEqual([["streamlink", "--stream-url", "https://twitch.tv/canal_x", "best"]]);
  });

  it("streamlink ausente dá instrução de instalação", async () => {
    const run = async () => {
      throw Object.assign(new Error("spawn streamlink ENOENT"), { code: "ENOENT" });
    };
    await expect(streamlinkSource({ run })({ id: "m", channelLogin: "canal_x" })).rejects.toThrow(/pip install streamlink/);
  });

  it("canal fora do ar (streamlink falha) dá erro claro", async () => {
    const run = async () => {
      throw new Error("error: No playable streams found on this URL");
    };
    await expect(streamlinkSource({ run })({ id: "m", channelLogin: "canal_x" })).rejects.toThrow(/sem transmissão|No playable/i);
  });

  it("recusa login suspeito antes de chamar o programa", async () => {
    let called = false;
    const run = async () => {
      called = true;
      return "";
    };
    await expect(streamlinkSource({ run })({ id: "m", channelLogin: "a b; rm -rf" })).rejects.toThrow(/inválido/i);
    expect(called).toBe(false);
  });
});