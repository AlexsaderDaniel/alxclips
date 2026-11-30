import { describe, expect, it } from "vitest";
import type { BillingDeps } from "@alx/billing";
import { startBillingJob } from "../src/billing/job";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("consulta das assinaturas no worker", () => {
  it("consulta ao ligar e de tempos em tempos, sem rodar duas rodadas juntas", async () => {
    let running = 0, most = 0, rounds = 0;
    const pool = { query: async () => { rounds++; most = Math.max(most, ++running); await wait(40); running--; return { rows: [] }; } };
    const stop = startBillingJob({ pool, now: () => new Date() } as unknown as BillingDeps, 5);
    await wait(140);
    stop();
    const done = rounds;
    await wait(80);
    expect(done).toBeGreaterThanOrEqual(2);
    expect(most).toBe(1);
    expect(rounds).toBe(done);
  });

  it("erro numa rodada não para as próximas", async () => {
    let rounds = 0;
    const logs: string[] = [];
    const pool = { query: async () => { rounds++; throw new Error("banco fora"); } };
    const stop = startBillingJob({ pool, now: () => new Date(), log: (l: string) => logs.push(l) } as unknown as BillingDeps, 5);
    await wait(60);
    stop();
    expect(rounds).toBeGreaterThanOrEqual(2);
    expect(logs[0]).toContain("banco fora");
  });

  it("pagamento desligado: não faz nada", () => {
    expect(() => startBillingJob(null)()).not.toThrow();
  });
});
