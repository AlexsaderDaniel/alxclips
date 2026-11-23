import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb } from "@alx/db/testing";
import type { HelixCore as Helix } from "@alx/twitch";
import { approvalRate, importVerdicts } from "../src/phase0/verdicts";
import { buildReport, buildVodLink } from "../src/phase0/report";

const T0 = 1_700_000_000_000;
let pool: Pool;
let userId: string;
let monitorId: string;
let momentIds: string[];
let dir: string;

beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
});
afterAll(async () => {
  await pool.end();
});

beforeEach(async () => {
  await pool.query("TRUNCATE users CASCADE");
  userId = (await pool.query("INSERT INTO users (twitch_user_id, twitch_login, plan_id) VALUES ('1','op','beta') RETURNING id")).rows[0].id;
  const profile = (await pool.query("INSERT INTO cut_profiles (user_id, name) VALUES ($1,'p') RETURNING id", [userId])).rows[0].id;
  monitorId = (
    await pool.query(
      `INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status)
       VALUES ($1,'777','canal','chat_only',$2,'stopped') RETURNING id`,
      [userId, profile],
    )
  ).rows[0].id;
  momentIds = [];
  // 6 momentos, picos em T0 + 3725 s, +4000 s, ...
  for (let i = 0; i < 6; i++) {
    const peak = T0 + 3_725_000 + i * 300_000;
    const r = await pool.query(
      `INSERT INTO moments (monitor_id, start_ts, end_ts, peak_ts, score, reason, signals, source)
       VALUES ($1, to_timestamp(($2::double precision - 12000) / 1000), to_timestamp(($2::double precision + 8000) / 1000),
               to_timestamp($2::double precision / 1000), $3, 'chat_spike', '{}', 'chat_only') RETURNING id`,
      [monitorId, peak, 0.7 + i * 0.01],
    );
    momentIds.push(r.rows[0].id);
  }
  dir = await mkdtemp(path.join(tmpdir(), "alx-report-"));
});

const helixWith = (video: { id: string; createdAt: number } | null): Helix => ({
  getSelf: async () => ({ id: "1", login: "op" }),
  getUserByLogin: async () => null,
  getStream: async () => null,
  getLatestArchive: async () => video,
});

describe("buildVodLink", () => {
  it("monta o link com horas, minutos e segundos", () => {
    expect(buildVodLink("123", 3725)).toBe("https://www.twitch.tv/videos/123?t=1h2m5s");
    expect(buildVodLink("123", 59)).toBe("https://www.twitch.tv/videos/123?t=0h0m59s");
    expect(buildVodLink("123", 7200)).toBe("https://www.twitch.tv/videos/123?t=2h0m0s");
  });
  it("deslocamento negativo vira zero e frações são arredondadas para baixo", () => {
    expect(buildVodLink("123", -4)).toBe("https://www.twitch.tv/videos/123?t=0h0m0s");
    expect(buildVodLink("123", 61.9)).toBe("https://www.twitch.tv/videos/123?t=0h1m1s");
  });
});

describe("buildReport", () => {
  it("gera o link do VOD no minuto do pico e o CSV de revisão", async () => {
    const { rows, csvPath } = await buildReport(pool, helixWith({ id: "123", createdAt: T0 }), monitorId, dir);
    expect(rows).toHaveLength(6);
    expect(rows[0]).toMatchObject({ momentId: momentIds[0], link: "https://www.twitch.tv/videos/123?t=1h2m5s", reason: "chat_spike" });
    expect(rows[0]?.score).toBeCloseTo(0.7, 2);
    const csv = (await readFile(csvPath, "utf8")).trim().split("\n");
    expect(csv[0]).toBe("momentId,link,score,reason,veredito");
    expect(csv).toHaveLength(7);
    expect(csv[1]).toBe(`${momentIds[0]},https://www.twitch.tv/videos/123?t=1h2m5s,0.70,chat_spike,`);
  });

  it("sem VOD marca 'sem VOD' em vez de gerar link quebrado", async () => {
    const { rows, csvPath } = await buildReport(pool, helixWith(null), monitorId, dir);
    expect(rows.every((r) => r.link === null && r.note === "sem VOD")).toBe(true);
    expect((await readFile(csvPath, "utf8")).split("\n")[1]).toContain(",sem VOD,");
  });

  it("VOD mais novo que o momento não é usado (não é o VOD daquela live)", async () => {
    const { rows } = await buildReport(pool, helixWith({ id: "999", createdAt: T0 + 10_000_000 }), monitorId, dir);
    expect(rows.every((r) => r.link === null)).toBe(true);
  });
});

describe("importVerdicts e approvalRate", () => {
  const csv = (...verdicts: string[]) =>
    ["momentId,link,score,reason,veredito", ...verdicts.map((v, i) => `${momentIds[i]},x,0.70,chat_spike,${v}`)].join("\n") + "\n";
  const write = async (content: string) => {
    const p = path.join(dir, "v.csv");
    await writeFile(p, content, "utf8");
    return p;
  };
  const feedbackCount = async () => (await pool.query("SELECT count(*)::int AS n FROM moment_feedback")).rows[0].n;
  const states = async () => (await pool.query("SELECT state FROM moments ORDER BY peak_ts")).rows.map((r) => r.state);

  it("importa 's' e 'n' (qualquer caixa), deixa vazio pendente e atualiza o estado", async () => {
    const r = await importVerdicts(pool, userId, await write(csv("S", "n", "")));
    expect(r).toEqual({ imported: 2 });
    expect((await states()).slice(0, 3)).toEqual(["approved", "discarded", "pending"]);
    const fb = (await pool.query("SELECT decision FROM moment_feedback ORDER BY id")).rows.map((x) => x.decision);
    expect(fb).toEqual(["approved", "discarded"]);
    expect((await pool.query("SELECT decided_at FROM moments WHERE id = $1", [momentIds[0]])).rows[0].decided_at).not.toBeNull();
  });

  it("valor inválido lança com o número da linha e não importa nada", async () => {
    await expect(importVerdicts(pool, userId, await write(csv("s", "n", "talvez")))).rejects.toThrow(/linha 4/);
    expect(await feedbackCount()).toBe(0);
    expect((await states()).every((s) => s === "pending")).toBe(true);
  });

  it("momento inexistente lança com o número da linha", async () => {
    const bad = "momentId,link,score,reason,veredito\n00000000-0000-0000-0000-000000000000,x,0.7,chat_spike,s\n";
    await expect(importVerdicts(pool, userId, await write(bad))).rejects.toThrow(/linha 2.*não encontrado/);
  });

  it("reimportar não duplica o feedback e permite mudar de ideia", async () => {
    await importVerdicts(pool, userId, await write(csv("s", "n")));
    await importVerdicts(pool, userId, await write(csv("s", "n")));
    expect(await feedbackCount()).toBe(2);
    await importVerdicts(pool, userId, await write(csv("n", "n")));
    expect(await feedbackCount()).toBe(2);
    expect((await states()).slice(0, 2)).toEqual(["discarded", "discarded"]);
  });

  it("approvalRate: 3 aprovados, 1 descartado e 2 pendentes dá 0,75", async () => {
    await importVerdicts(pool, userId, await write(csv("s", "s", "s", "n")));
    expect(await approvalRate(pool, [monitorId])).toEqual({ approved: 3, discarded: 1, rate: 0.75 });
  });

  it("approvalRate sem decididos devolve rate null", async () => {
    expect(await approvalRate(pool, [monitorId])).toEqual({ approved: 0, discarded: 0, rate: null });
  });
});
