import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { fillAvatars } from "../src/monitor/avatars";

let pool: Pool;
beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
});
afterAll(async () => {
  await pool.end();
});

async function monitor(userId: string, channelId: string, login: string, avatar: string | null = null, hidden = false) {
  const prof = (await pool.query("INSERT INTO cut_profiles (user_id, name) VALUES ($1,'p') RETURNING id", [userId])).rows[0].id;
  return (
    await pool.query(
      `INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status, avatar_url, hidden_at)
       VALUES ($1,$2,$3,'buffer',$4,$5,$6,$7) RETURNING id`,
      [userId, channelId, login, prof, hidden ? "stopped" : "stopped", avatar, hidden ? new Date() : null],
    )
  ).rows[0].id as string;
}
const avatarOf = async (id: string) => (await pool.query("SELECT avatar_url FROM monitors WHERE id = $1", [id])).rows[0].avatar_url as string | null;

describe("fillAvatars", () => {
  it("preenche só os monitores sem foto, todos os do mesmo canal, e pede cada canal uma vez", async () => {
    const u = await seedUser(pool);
    const a1 = await monitor(u, "100", "a");
    const a2 = await monitor(u, "100", "a", null, true); // histórico do mesmo canal
    const b = await monitor(u, "200", "b");
    const c = await monitor(u, "300", "c", "https://ja-tem.png");
    const asked: string[][] = [];
    const n = await fillAvatars(pool, async (ids) => (asked.push(ids), new Map([["100", "https://img/a.png"], ["200", "https://img/b.png"]])));
    expect(n).toBe(3);
    expect(asked).toEqual([["100", "200"]]);
    expect(await avatarOf(a1)).toBe("https://img/a.png");
    expect(await avatarOf(a2)).toBe("https://img/a.png");
    expect(await avatarOf(b)).toBe("https://img/b.png");
    expect(await avatarOf(c)).toBe("https://ja-tem.png");
  });

  it("ids que não são da Twitch (números) não são pedidos: um id inválido faria a Twitch recusar o lote inteiro", async () => {
    const u = await seedUser(pool);
    await monitor(u, "seed-de-teste", "x");
    const real = await monitor(u, "500", "real");
    const asked: string[][] = [];
    await fillAvatars(pool, async (ids) => (asked.push(ids), new Map([["500", "https://img/r.png"]])));
    expect(asked.flat()).not.toContain("seed-de-teste");
    expect(asked.flat()).toContain("500");
    expect(await avatarOf(real)).toBe("https://img/r.png");
  });

  it("canal sem foto na resposta fica nulo; falha da Twitch não derruba nada", async () => {
    const u = await seedUser(pool);
    const m = await monitor(u, "400", "d");
    expect(await fillAvatars(pool, async () => new Map())).toBe(0);
    expect(await avatarOf(m)).toBeNull();
    await expect(fillAvatars(pool, async () => { throw new Error("Twitch fora"); })).resolves.toBe(0);
  });
});
