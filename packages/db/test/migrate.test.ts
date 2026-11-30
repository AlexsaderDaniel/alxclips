import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "../src/migrate";
import { resetTestDb } from "../src/testing";

let pool: Pool;
beforeAll(async () => {
  pool = await resetTestDb();
});
afterAll(async () => {
  await pool.end();
});

describe("migrate", () => {
  it("cria as 28 tabelas (22 do schema + pauses + recurring_costs + auth_tokens + auth_attempts + channel_framing + subscriptions) mais schema_migrations", async () => {
    const applied = await migrate(pool);
    expect(applied).toEqual(["001_init.sql", "002_chat_only.sql", "003_pauses.sql", "004_detection_mode.sql", "005_max_volume.sql", "006_monitor_hidden.sql", "007_auto_cuts_limit.sql", "008_moment_deleted.sql", "009_monitor_sensitivity.sql", "010_monitor_avatar.sql", "011_monitor_session.sql", "012_export_aspects.sql", "013_project_shelved.sql", "014_project_edited.sql", "015_recurring_costs.sql", "016_one_monitor.sql", "017_plans.sql", "018_file_expiry.sql", "019_email_accounts.sql", "020_channel_framing.sql", "021_subscriptions.sql", "022_plan_limits.sql", "023_subscription_synced.sql", "024_profile_photo.sql", "025_business_active.sql", "026_country.sql"]);
    const { rows } = await pool.query(
      "SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'",
    );
    expect(rows[0].n).toBe(29);
  });

  it("segunda chamada não aplica nada", async () => {
    expect(await migrate(pool)).toEqual([]);
  });

  it("aceita source 'chat_only' em moments e capture_mode 'chat_only' em monitors", async () => {
    await pool.query("INSERT INTO users (twitch_user_id, twitch_login, plan_id) VALUES ('1','a','beta')");
    await pool.query("INSERT INTO cut_profiles (user_id, name) SELECT id, 'p' FROM users");
    await pool.query(
      `INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id)
       SELECT u.id, '9', 'c', 'chat_only', p.id FROM users u JOIN cut_profiles p ON p.user_id = u.id`,
    );
    await pool.query(
      `INSERT INTO moments (monitor_id, start_ts, end_ts, peak_ts, score, reason, source)
       SELECT id, now(), now() + interval '20 seconds', now(), 0.8, 'chat_spike', 'chat_only' FROM monitors`,
    );
    const { rows } = await pool.query("SELECT source FROM moments");
    expect(rows[0].source).toBe("chat_only");
  });
});
