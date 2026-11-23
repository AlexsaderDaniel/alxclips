import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { spawnChild } from "../src/monitor/child";

const fixture = (n: string) => fileURLToPath(new URL(`./fixtures/${n}`, import.meta.url));
const exitOf = (h: ReturnType<typeof spawnChild>) => new Promise<number | null>((res) => h.onExit(res));

describe("spawnChild", () => {
  it("avisa o código de saída do processo filho", async () => {
    const h = spawnChild("m1", { entry: fixture("exit3.mjs"), execArgv: [] });
    expect(await exitOf(h)).toBe(3);
  });

  it("kill() encerra um filho que não termina sozinho", async () => {
    const h = spawnChild("m2", { entry: fixture("sleep.mjs"), execArgv: [] });
    const done = exitOf(h);
    await new Promise((r) => setTimeout(r, 400));
    h.kill();
    await expect(Promise.race([done, new Promise((_, rej) => setTimeout(() => rej(new Error("não encerrou")), 8000))])).resolves.not.toBe(undefined);
  });

  it("repassa o id do monitor como argumento", async () => {
    const h = spawnChild("abc-123", { entry: fixture("argv.mjs"), execArgv: [] });
    expect(await exitOf(h)).toBe(7);
  });
});