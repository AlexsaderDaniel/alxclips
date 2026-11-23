import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { validateProject } from "@alx/project";
import { MemoryS3 } from "@alx/storage";
import { HelixError } from "@alx/twitch";
import { cutOfficial, type OfficialHelix } from "../src/capture/official-clip";

let pool: Pool;
let dir: string;
let mp4: Buffer;
let userId: string;
let momentId: string;
let monitorId: string;

beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
  dir = mkdtempSync(join(tmpdir(), "alx-off-"));
  const f = join(dir, "clip.mp4");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=size=1920x1080:rate=30", "-f", "lavfi", "-i", "sine=frequency=440", "-t", "3", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", f]);
  mp4 = readFileSync(f);
}, 60_000);
afterAll(async () => {
  await pool.end();
  rmSync(dir, { recursive: true, force: true });
});

beforeEach(async () => {
  await pool.query("TRUNCATE users CASCADE");
  userId = await seedUser(pool);
  await pool.query("UPDATE users SET twitch_user_id = '777' WHERE id = $1", [userId]);
  await pool.query(
    `INSERT INTO twitch_connections (user_id, scopes, access_token_enc, refresh_token_enc, expires_at, own_channel_id, can_download_clips)
     VALUES ($1, ARRAY['clips:edit'], decode('00','hex'), decode('00','hex'), now(), '777', true)`,
    [userId],
  );
  const prof = (await pool.query("INSERT INTO cut_profiles (user_id, name, is_default) VALUES ($1,'p',true) RETURNING id", [userId])).rows[0].id;
  monitorId = (
    await pool.query(
      `INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status)
       VALUES ($1,'777','meu_canal','official_clip',$2,'running') RETURNING id`,
      [userId, prof],
    )
  ).rows[0].id;
  momentId = (
    await pool.query(
      `INSERT INTO moments (monitor_id, start_ts, end_ts, peak_ts, score, reason, signals, source, twitch_clip_id)
       VALUES ($1, now(), now() + interval '20 seconds', now() + interval '10 seconds', 0.8, 'chat_spike', '{}', 'official_clip', NULL) RETURNING id`,
      [monitorId],
    )
  ).rows[0].id;
});

function world(over: Partial<OfficialHelix> = {}) {
  let clock = 1_700_000_000_000;
  const calls: string[] = [];
  const helix: OfficialHelix = {
    createClip: async (b, d) => {
      calls.push(`create:${b}:${d}`);
      return { clipId: "ClipSlug" };
    },
    getClip: async () => ({ id: "ClipSlug", duration: 3 }),
    getClipDownload: async () => ({ landscapeUrl: "https://cdn/clip.mp4", portraitUrl: null }),
    ...over,
  };
  const s3 = new MemoryS3();
  const fetchFn = (async () => new Response(new Uint8Array(mp4), { status: 200 })) as unknown as typeof fetch;
  return {
    s3, calls,
    deps: { pool, s3, helixFor: () => helix, fetchFn, now: () => clock, sleep: async (ms: number) => void (clock += ms), pendingTtlH: 48 },
  };
}

describe("cutOfficial", () => {
  it("sucesso: cria o clipe de min(60, máx do perfil), baixa, guarda no S3 e devolve asset e projeto válidos", async () => {
    const w = world();
    const r = await cutOfficial(w.deps, momentId);
    if ("error" in r) throw new Error(r.error);
    expect(w.calls).toEqual(["create:777:60"]);
    const a = (await pool.query("SELECT origin, storage_key FROM assets WHERE id = $1", [r.assetId])).rows[0];
    expect(a.origin).toBe("twitch_clip");
    expect(w.s3.has(a.storage_key)).toBe(true);
    const proj = (await pool.query("SELECT doc FROM projects WHERE id = $1", [r.projectId])).rows[0].doc;
    expect(validateProject(proj).ok).toBe(true);
    expect(proj.assets[0].origin).toBe("twitch_clip");
    expect(proj.assets[0].provenance.clipId).toBe("ClipSlug");
    expect(proj.assets[0].width).toBe(1920);
    expect((await pool.query("SELECT twitch_clip_id FROM moments WHERE id = $1", [momentId])).rows[0].twitch_clip_id).toBe("ClipSlug");
  }, 30_000);

  it("403 ao criar (clipes desativados) => clips_desativados", async () => {
    const w = world({ createClip: async () => { throw new HelixError(403); } });
    expect(await cutOfficial(w.deps, momentId)).toEqual({ error: "clips_desativados" });
  });

  it("404 ao criar (canal fora do ar) => clip_nao_criado", async () => {
    const w = world({ createClip: async () => { throw new HelixError(404); } });
    expect(await cutOfficial(w.deps, momentId)).toEqual({ error: "clip_nao_criado" });
  });

  it("clipe que não aparece em 60 s => clip_nao_criado", async () => {
    const w = world({ getClip: async () => null });
    expect(await cutOfficial(w.deps, momentId)).toEqual({ error: "clip_nao_criado" });
  });

  it("clipe que aparece depois de algumas tentativas funciona", async () => {
    let n = 0;
    const w = world({ getClip: async () => (++n < 4 ? null : { id: "ClipSlug", duration: 3 }) });
    expect("assetId" in (await cutOfficial(w.deps, momentId))).toBe(true);
  }, 30_000);

  it("landscapeUrl nulo => sem_url; lista vazia => sem_url", async () => {
    const a = world({ getClipDownload: async () => ({ landscapeUrl: null, portraitUrl: null }) });
    expect(await cutOfficial(a.deps, momentId)).toEqual({ error: "sem_url" });
    const b = world({ getClipDownload: async () => null });
    expect(await cutOfficial(b.deps, momentId)).toEqual({ error: "sem_url" });
  });

  it("403 no download (não é editor) => sem_permissao", async () => {
    const w = world({ getClipDownload: async () => { throw new HelixError(403); } });
    expect(await cutOfficial(w.deps, momentId)).toEqual({ error: "sem_permissao" });
  });

  it("conexão sem can_download_clips => sem_permissao, sem chamar a Twitch", async () => {
    await pool.query("UPDATE twitch_connections SET can_download_clips = false WHERE user_id = $1", [userId]);
    const w = world();
    expect(await cutOfficial(w.deps, momentId)).toEqual({ error: "sem_permissao" });
    expect(w.calls).toEqual([]);
  });

  it("repetir o corte do mesmo momento devolve o mesmo projeto sem criar outro clipe", async () => {
    const w = world();
    const a = await cutOfficial(w.deps, momentId);
    const b = await cutOfficial(w.deps, momentId);
    expect(b).toEqual(a);
    expect(w.calls).toHaveLength(1);
  }, 30_000);

  it("falha no download do arquivo (HTTP 500) => sem_url", async () => {
    const w = world();
    w.deps.fetchFn = (async () => new Response("x", { status: 500 })) as unknown as typeof fetch;
    expect(await cutOfficial(w.deps, momentId)).toEqual({ error: "sem_url" });
  });
});