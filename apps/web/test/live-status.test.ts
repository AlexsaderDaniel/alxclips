import { describe, expect, it } from "vitest";
import { cachedLive } from "../lib/live-status";

describe("canal online ou offline", () => {
  it("responde por canal e só pergunta de novo à Twitch depois de 1 minuto", async () => {
    const asked: string[][] = [];
    let t = 0;
    const live = cachedLive(async (ids) => (asked.push(ids), new Set(["1"])), () => t);
    expect(await live(["1", "2", "1"])).toEqual(new Map([["1", true], ["2", false]]));
    t = 59_000;
    await live(["1", "2", "3"]);
    t = 61_000;
    await live(["1"]);
    expect(asked).toEqual([["1", "2"], ["3"], ["1"]]);
  });

  it("Twitch fora do ar vira 'não sei' (nunca 'offline') e não é repetida a cada pedido", async () => {
    let calls = 0;
    const live = cachedLive(async () => { calls++; throw new Error("fora do ar"); }, () => 0);
    expect(await live(["1"])).toEqual(new Map([["1", null]]));
    await live(["1"]);
    expect(calls).toBe(1);
  });
});
