import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { formatBrl, formatUsd, jobsOverview, liveMonitors, monthOverview, payablesByProvider, recurringCostsOfMonth, usageByUser } from "../src/index";

let pool: Pool;
beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
  process.env.FX_USD_BRL = "5";
});
afterAll(async () => {
  await pool.end();
});
beforeEach(async () => {
  await pool.query("TRUNCATE cost_events, fixed_costs, recurring_costs, payments, jobs, users CASCADE");
});

describe("despesas fixas mensais (recurring_costs)", () => {
  const add = (name: string, minor: number, from: string, until: string | null = null, day: number | null = null, est = false) =>
    pool.query("INSERT INTO recurring_costs (name, amount_minor, due_day, estimated, from_month, until_month) VALUES ($1,$2,$3,$4,$5,$6)", [name, minor, day, est, `${from}-01`, until ? `${until}-01` : null]);

  it("recurringCostsOfMonth traz só o que vale no mês (começou antes e não terminou), por dia de pagamento", async () => {
    await add("Claude Code", 11000, "2026-09", null, 23);
    await add("VPS", 8000, "2026-11", null, null, true);
    await add("Antigo", 5000, "2026-01", "2026-10");
    await add("Futuro", 1000, "2026-12");
    const r = await recurringCostsOfMonth(pool, "2026-11");
    expect(r.map((x) => [x.name, x.amountMinor, x.dueDay, x.estimated])).toEqual([["Claude Code", 11000, 23, false], ["VPS", 8000, null, true]]);
    expect(typeof r[0]!.id).toBe("string");
    expect((await recurringCostsOfMonth(pool, "2026-10")).map((x) => x.name)).toEqual(["Claude Code", "Antigo"]);
  });

  it("entram no custo do mês, convertidas em dólar pelo câmbio (R$ 110 a 5 = US$ 22), e a margem desconta", async () => {
    const u = await seedUser(pool);
    await add("Claude Code", 11000, "2026-09");
    await cost("vps", 3_000_000, "2026-11-10T12:00:00Z");
    await pay(u, 20000, "2026-11-12T12:00:00Z");
    const r = await monthOverview(pool, "2026-11");
    expect(r.costMicroUsd).toBe(25_000_000);
    expect(r.marginMinor).toBe(20000 - 12500);
    expect(r.previous.costMicroUsd).toBe(22_000_000); // outubro também tinha a despesa
    expect((await monthOverview(pool, "2026-08")).costMicroUsd).toBe(0); // antes de começar, não
  });
});

let k = 0;
async function cost(provider: string, micro: number, at: string, userId?: string) {
  await pool.query(
    `INSERT INTO cost_events (occurred_at, provider, service, unit, units, unit_cost_usd, total_cost_micro_usd, user_id, idempotency_key)
     VALUES ($1,$2,'s','u',1,1,$3,$4,$5)`,
    [at, provider, micro, userId ?? null, `k${++k}`],
  );
}
async function pay(userId: string, minor: number, at: string, currency = "BRL") {
  await pool.query("INSERT INTO payments (user_id, amount_minor, currency, created_at) VALUES ($1,$2,$3,$4)", [userId, minor, currency, at]);
}

describe("formatUsd / formatBrl", () => {
  it("formata em pt-BR", () => {
    expect(formatUsd(0)).toBe("US$ 0,00");
    expect(formatUsd(3_000_000)).toBe("US$ 3,00");
    expect(formatUsd(1_234_560_000)).toBe("US$ 1.234,56");
    expect(formatBrl(5000)).toBe("R$ 50,00");
  });
});

describe("monthOverview", () => {
  it("custo 3.000.000 µUSD e receita 5000 centavos com câmbio 5: margem de 3500 centavos", async () => {
    const u = await seedUser(pool);
    await cost("vps", 3_000_000, "2026-11-10T12:00:00Z");
    await pay(u, 5000, "2026-11-12T12:00:00Z");
    const r = await monthOverview(pool, "2026-11");
    expect(r).toMatchObject({ revenueMinor: 5000, costMicroUsd: 3_000_000, marginMinor: 3500 });
  });

  it("o mês anterior vem junto e dados de outros meses não entram", async () => {
    const u = await seedUser(pool);
    await cost("vps", 1_000_000, "2026-10-31T23:59:59Z");
    await cost("vps", 2_000_000, "2026-11-01T00:00:00Z");
    await cost("vps", 9_000_000, "2026-12-01T00:00:00Z");
    await pay(u, 1000, "2026-10-15T00:00:00Z");
    await pay(u, 4000, "2026-11-15T00:00:00Z");
    const r = await monthOverview(pool, "2026-11");
    expect(r.costMicroUsd).toBe(2_000_000);
    expect(r.revenueMinor).toBe(4000);
    expect(r.previous).toEqual({ revenueMinor: 1000, costMicroUsd: 1_000_000 });
  });

  it("custos fixos do mês entram no custo; pagamentos não pagos e em outra moeda não entram na receita", async () => {
    const u = await seedUser(pool);
    await pool.query("INSERT INTO fixed_costs (provider, item, month, amount_micro_usd) VALUES ('vps','mensalidade','2026-11-01',2000000)");
    await pay(u, 1000, "2026-11-05T00:00:00Z");
    await pay(u, 7777, "2026-11-05T00:00:00Z", "USD");
    await pool.query("INSERT INTO payments (user_id, amount_minor, currency, status, created_at) VALUES ($1,3333,'BRL','failed','2026-11-05')", [u]);
    const r = await monthOverview(pool, "2026-11");
    expect(r.costMicroUsd).toBe(2_000_000);
    expect(r.revenueMinor).toBe(1000);
  });

  it("mês sem dados devolve zeros, não erro", async () => {
    expect(await monthOverview(pool, "2030-01")).toEqual({ revenueMinor: 0, costMicroUsd: 0, marginMinor: 0, previous: { revenueMinor: 0, costMicroUsd: 0 } });
  });

  it("mês no formato errado lança", async () => {
    await expect(monthOverview(pool, "2026-13")).rejects.toThrow();
    await expect(monthOverview(pool, "novembro")).rejects.toThrow();
  });
});

describe("payablesByProvider", () => {
  it("previsão = gasto ÷ dias decorridos × dias do mês + fixo (dia 10, mês de 30 dias)", async () => {
    await cost("vps", 1_000_000, "2026-11-05T00:00:00Z");
    await pool.query("INSERT INTO fixed_costs (provider, item, month, amount_micro_usd) VALUES ('vps','mensalidade','2026-11-01',2000000)");
    const r = await payablesByProvider(pool, "2026-11", new Date("2026-11-10T12:00:00Z"));
    expect(r).toEqual([{ provider: "vps", spentMicroUsd: 1_000_000, forecastMicroUsd: 5_000_000 }]);
  });

  it("provedor só com custo fixo aparece; mês passado prevê o que já foi gasto", async () => {
    await pool.query("INSERT INTO fixed_costs (provider, item, month, amount_micro_usd) VALUES ('s3','plano','2026-10-01',500000)");
    await cost("vps", 700_000, "2026-10-20T00:00:00Z");
    const r = await payablesByProvider(pool, "2026-10", new Date("2026-11-23T00:00:00Z"));
    expect(r).toEqual([
      { provider: "s3", spentMicroUsd: 0, forecastMicroUsd: 500_000 },
      { provider: "vps", spentMicroUsd: 700_000, forecastMicroUsd: 700_000 },
    ]);
  });
});

describe("usageByUser", () => {
  it("margem por cliente e destaque para margem negativa", async () => {
    const a = await seedUser(pool);
    const b = await seedUser(pool);
    await cost("vps", 3_000_000, "2026-11-10T00:00:00Z", a); // custo R$ 15,00
    await pay(a, 5000, "2026-11-11T00:00:00Z");
    await cost("vps", 6_000_000, "2026-11-10T00:00:00Z", b); // custo R$ 30,00
    await pay(b, 1000, "2026-11-11T00:00:00Z");
    const r = await usageByUser(pool, "2026-11");
    const ra = r.find((x) => x.userId === a)!;
    const rb = r.find((x) => x.userId === b)!;
    expect(ra).toMatchObject({ costMicroUsd: 3_000_000, revenueMinor: 5000, marginMinor: 3500, negative: false });
    expect(rb).toMatchObject({ costMicroUsd: 6_000_000, revenueMinor: 1000, marginMinor: -2000, negative: true });
    expect(r[0]!.userId).toBe(b); // quem dá prejuízo vem primeiro
  });

  it("usuário só com pagamento aparece com custo zero", async () => {
    const a = await seedUser(pool);
    await pay(a, 2000, "2026-11-11T00:00:00Z");
    expect(await usageByUser(pool, "2026-11")).toEqual([{ userId: a, costMicroUsd: 0, revenueMinor: 2000, marginMinor: 2000, negative: false }]);
  });
});

describe("liveMonitors e jobsOverview", () => {
  it("lista monitores ativos com atraso do sinal e momentos da última hora", async () => {
    const u = await seedUser(pool);
    const prof = (await pool.query("INSERT INTO cut_profiles (user_id, name) VALUES ($1,'p') RETURNING id", [u])).rows[0].id;
    const m = (
      await pool.query(
        `INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status, last_heartbeat_at)
         VALUES ($1,'1','canal','buffer',$2,'running', now() - interval '20 seconds') RETURNING id`,
        [u, prof],
      )
    ).rows[0].id;
    await pool.query("INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status) VALUES ($1,'2','parado','buffer',$2,'stopped')", [u, prof]);
    for (const age of ["10 minutes", "30 minutes", "3 hours"]) {
      await pool.query(`INSERT INTO moments (monitor_id, start_ts, end_ts, peak_ts, score, reason, source, created_at) VALUES ($1, now(), now() + interval '9 s', now(), 0.5, 'chat_spike','buffer', now() - interval '${age}')`, [m]);
    }
    const r = await liveMonitors(pool);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ monitorId: m, channel: "canal", status: "running", momentsLastHour: 2 });
    expect(r[0]!.staleSec).toBeGreaterThanOrEqual(19);
    expect(r[0]!.staleSec).toBeLessThan(40);
  });

  it("jobs por tipo: na fila, rodando e falhos nas últimas 24 h", async () => {
    const add = (type: string, state: string, finished: string | null, key: string) =>
      pool.query("INSERT INTO jobs (type, state, idempotency_key, finished_at) VALUES ($1,$2,$3,$4)", [type, state, key, finished]);
    await add("render", "queued", null, "a");
    await add("render", "queued", null, "b");
    await add("render", "running", null, "c");
    await add("render", "failed", new Date().toISOString(), "d");
    await add("render", "failed", new Date(Date.now() - 3 * 86400_000).toISOString(), "e");
    await add("cut", "succeeded", new Date().toISOString(), "f");
    const r = await jobsOverview(pool);
    expect(r.find((x) => x.type === "render")).toEqual({ type: "render", queued: 2, running: 1, failed24h: 1 });
    expect(r.find((x) => x.type === "cut")).toEqual({ type: "cut", queued: 0, running: 0, failed24h: 0 });
  });
});
