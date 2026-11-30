import { mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb } from "@alx/db/testing";
import { acquireSingleton } from "@alx/worker/singleton";
import { checkHealth, type HealthDeps } from "../lib/health";

let pool: Pool;
let dir: string;
const http = createServer((_q, r) => r.writeHead(404).end());
let port: number;
beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
  dir = mkdtempSync(join(tmpdir(), "alx-saude-"));
  await new Promise<void>((res) => http.listen(0, "127.0.0.1", res));
  port = (http.address() as { port: number }).port;
});
afterAll(async () => {
  await pool.end();
  await new Promise((res) => http.close(res));
  rmSync(dir, { recursive: true, force: true });
});

const GB = 1024 ** 3;
const deps = (o: Partial<HealthDeps> = {}): HealthDeps => ({
  pool, redisUrl: process.env.REDIS_URL ?? "redis://localhost:6380", realtimeUrl: `http://127.0.0.1:${port}/`,
  storagePing: async () => undefined, disk: async () => ({ free: 50 * GB, total: 100 * GB }), memory: () => ({ free: 4 * GB, total: 8 * GB }),
  payments: null, timeoutMs: 1500, ...o,
});
const of = async (id: string, o: Partial<HealthDeps> = {}) => (await checkHealth(deps(o))).find((c) => c.id === id)!;

describe("saúde do site", () => {
  it("com tudo de pé, traz um item por serviço", async () => {
    const release = await acquireSingleton(pool, "worker");
    const all = await checkHealth(deps());
    await release!();
    expect(all.map((c) => c.id)).toEqual(["site", "worker", "realtime", "database", "queue", "storage", "mercadopago", "disk", "memory", "backup"]);
    expect(all.filter((c) => c.id !== "backup").map((c) => [c.id, c.state])).toEqual(all.filter((c) => c.id !== "backup").map((c) => [c.id, "ok"]));
  });

  it("o gravador é visto pela trava dele no banco, sem tomá-la", async () => {
    expect((await of("worker")).state).toBe("down");
    const release = await acquireSingleton(pool, "worker");
    expect((await of("worker")).state).toBe("ok");
    await release!();
    expect((await of("worker")).state).toBe("down");
    const again = await acquireSingleton(pool, "worker"); // a checagem não ficou segurando a trava
    expect(again).not.toBeNull();
    await again!();
  });

  it("serviço fora do ar aparece como fora, sem derrubar os outros", async () => {
    expect((await of("realtime", { realtimeUrl: "http://127.0.0.1:1/" })).state).toBe("down");
    expect((await of("queue", { redisUrl: "redis://127.0.0.1:1" })).state).toBe("down");
    expect((await of("storage", { storagePing: async () => { throw new Error("recusado"); } })).state).toBe("down");
    const broken = new Pool({ connectionString: "postgres://postgres:dev@127.0.0.1:1/x" });
    const all = await checkHealth(deps({ pool: broken }));
    await broken.end();
    expect(all.find((c) => c.id === "database")!.state).toBe("down");
    expect(all.find((c) => c.id === "storage")!.state).toBe("ok");
  });

  it("pagamentos: desligado sem chaves, respondendo ou fora", async () => {
    expect(await of("mercadopago")).toMatchObject({ label: "Pagamentos (Mercado Pago)", state: "ok", detail: "Desligado: faltam as chaves." });
    expect(await of("mercadopago", { payments: async () => undefined })).toMatchObject({ state: "ok", detail: "Respondendo." });
    expect((await of("mercadopago", { payments: async () => { throw new Error("401"); } })).state).toBe("down");
  });

  it("um serviço que não responde não trava a tela", async () => {
    const c = await of("storage", { storagePing: () => new Promise(() => undefined), timeoutMs: 100 });
    expect(c).toMatchObject({ state: "down", detail: "Não respondeu a tempo." });
  });

  it("disco e memória avisam quando estão acabando", async () => {
    const disk = (free: number) => of("disk", { disk: async () => ({ free: free * GB, total: 100 * GB }) });
    expect((await disk(20)).state).toBe("ok");
    expect((await disk(10)).state).toBe("warn");
    expect((await disk(3)).state).toBe("down");
    expect((await disk(20)).detail).toBe("20,0 GB livres de 100,0 GB");
    expect((await of("memory", { memory: () => ({ free: 0.5 * GB, total: 8 * GB }) })).state).toBe("warn");
  });

  it("cópia de segurança: sem pasta configurada ou sem arquivo é problema; recente é ok; velha é atraso", async () => {
    expect((await of("backup")).state).toBe("down");
    expect((await of("backup", { backupDir: dir })).state).toBe("down");
    expect(await of("backup", { backupDir: join(dir, "nao-existe") })).toMatchObject({ state: "down", detail: "Ainda não há cópia de segurança automática." });
    writeFileSync(join(dir, ".parcial"), "x"); // cópia pela metade não conta
    expect((await of("backup", { backupDir: dir })).state).toBe("down");
    const file = join(dir, "alx.dump");
    writeFileSync(file, "x");
    expect((await of("backup", { backupDir: dir })).state).toBe("ok");
    const old = new Date(Date.now() - 72 * 3600_000);
    utimesSync(file, old, old);
    expect((await of("backup", { backupDir: dir })).state).toBe("warn");
  });
});
