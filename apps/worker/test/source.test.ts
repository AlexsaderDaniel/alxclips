import { describe, expect, it } from "vitest";
import { streamlinkSource } from "../src/capture/source";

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