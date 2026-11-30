import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { publicSite, stalledRecordings } from "../lib/vigia-checks";

let pool: Pool;
beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
});
afterAll(async () => {
  await pool.end();
});

const NOW = new Date("2026-11-30T12:00:00Z");
const answers = (status: number) => (async () => new Response("", { status })) as unknown as typeof fetch;
const states = async (o: { fetchFn?: typeof fetch; days?: number | Error; url?: string }) => {
  const r = await publicSite(o.url ?? "https://exemplo.com", {
    fetchFn: o.fetchFn ?? answers(200),
    certDays: async () => {
      if (o.days instanceof Error) throw o.days;
      return o.days ?? 60;
    },
  });
  return r.map((c) => `${c.id} ${c.state}`);
};

describe("endereço público", () => {
  it("responde e o certificado está longe de vencer", async () => {
    expect(await states({})).toEqual(["site ok", "cert ok"]);
    expect(await states({ fetchFn: answers(404) })).toEqual(["site ok", "cert ok"]);
  });

  it("erro do servidor ou sem resposta é site parado", async () => {
    expect(await states({ fetchFn: answers(502) })).toEqual(["site down", "cert ok"]);
    const none = (async () => { throw new Error("ECONNREFUSED"); }) as unknown as typeof fetch;
    expect(await states({ fetchFn: none, days: new Error("sem conexão") })).toEqual(["site down"]);
  });

  it("avisa 14 dias antes de o certificado vencer; no PC (sem https) não há certificado", async () => {
    expect(await states({ days: 13 })).toEqual(["site ok", "cert warn"]);
    expect(await states({ days: 14 })).toEqual(["site ok", "cert ok"]);
    expect(await states({ url: "http://localhost:3000" })).toEqual(["site ok"]);
  });
});

describe("gravação parada", () => {
  it("só conta monitor marcado como gravando sem sinal há mais de 10 minutos", async () => {
    const u = await seedUser(pool);
    const prof = (await pool.query("INSERT INTO cut_profiles (user_id, name) VALUES ($1,'p') RETURNING id", [u])).rows[0].id;
    const monitor = (status: string, minutesAgo: number) =>
      pool.query(
        "INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status, last_heartbeat_at) VALUES ($1,$2,'c','buffer',$3,$4,$5)",
        [u, `${status}${minutesAgo}`, prof, status, new Date(NOW.getTime() - minutesAgo * 60_000)],
      );
    await monitor("running", 2);
    await monitor("stopped", 90);
    expect(await stalledRecordings(pool, NOW)).toMatchObject({ id: "recording", state: "ok" });
    await monitor("running", 11);
    expect(await stalledRecordings(pool, NOW)).toMatchObject({ state: "down", detail: "1 live marcada como gravando sem sinal há mais de 10 minutos." });
  });
});
