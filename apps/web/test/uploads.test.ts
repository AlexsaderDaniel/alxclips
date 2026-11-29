import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { MemoryS3 } from "@alx/storage";
import example from "../../../packages/project/test/fixtures/exemplo-corte.v1.json";
import { handleUploadAsset } from "../lib/uploads";
import { sealSession, SESSION_COOKIE } from "../lib/session";

const SECRET = "s".repeat(40);
let pool: Pool;
let s3: MemoryS3;
beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
});
afterAll(async () => {
  await pool.end();
});
beforeEach(async () => {
  await pool.query("TRUNCATE users CASCADE");
  s3 = new MemoryS3();
});

async function project(userId: string): Promise<string> {
  const id = randomUUID();
  const doc = { ...structuredClone(example), id } as unknown;
  await pool.query("INSERT INTO projects (id, user_id, title, schema_version, revision, doc) VALUES ($1,$2,'t','1.0.0',1,$3)", [id, userId, JSON.stringify(doc)]);
  return id;
}
async function upload(userId: string | null, projectId: string, o: { id?: string; name?: string; type?: string; body?: Uint8Array; durationMs?: number; maxBytes?: number } = {}) {
  const id = o.id ?? randomUUID();
  const q = new URLSearchParams({ id, name: o.name ?? "musica.mp3", ...(o.durationMs !== undefined ? { durationMs: String(o.durationMs) } : {}) });
  const headers: Record<string, string> = { "content-type": o.type ?? "audio/mpeg" };
  if (userId) headers.cookie = `${SESSION_COOKIE}=${await sealSession({ userId, role: "user" }, SECRET)}`;
  const body = (o.body ?? new Uint8Array([1, 2, 3, 4, 5])) as Uint8Array<ArrayBuffer>;
  const res = await handleUploadAsset(new Request(`http://x/?${q}`, { method: "POST", headers, body: new Blob([body]) }), projectId, { pool, s3, secret: SECRET, maxBytes: o.maxBytes });
  return { id, res };
}

describe("subir mídia para o projeto (importar no editor)", () => {
  it("guarda o arquivo, cria o asset do usuário (origin upload) e devolve o link", async () => {
    const u = await seedUser(pool);
    const p = await project(u);
    const { id, res } = await upload(u, p, { durationMs: 31_000 });
    expect(res.status).toBe(201);
    const a = (await pool.query("SELECT * FROM assets WHERE id = $1", [id])).rows[0];
    expect(await res.json()).toEqual({ assetId: id, kind: "audio", storageKey: a.storage_key, url: `/api/assets/${id}/file` });
    expect(a).toMatchObject({ user_id: u, project_id: p, kind: "audio", origin: "upload", duration_ms: 31_000 });
    expect(Number(a.size_bytes)).toBe(5);
    expect(a.storage_key).toMatch(new RegExp(`^uploads/${u}/`));
    expect([...(await s3.get(a.storage_key))]).toEqual([1, 2, 3, 4, 5]);
  });

  it("plano encerrado não envia; sem Twitch, a mensagem pede para conectar", async () => {
    const u = await seedUser(pool);
    const p = await project(u);
    await pool.query("UPDATE users SET plan_id = 'teste', plan_ends_at = now() WHERE id = $1", [u]);
    const never = (await upload(u, p)).res;
    expect([never.status, await never.json()]).toEqual([403, { error: "Conecte sua conta da Twitch para começar o teste grátis." }]);
    await pool.query("UPDATE users SET plan_started_at = now() - interval '8 days' WHERE id = $1", [u]);
    const over = (await upload(u, p)).res;
    expect(over.status).toBe(403);
    expect(((await over.json()) as { error: string }).error).toContain("terminou");
    expect((await pool.query("SELECT 1 FROM assets")).rowCount).toBe(0);
  });

  it("vídeo e imagem também entram; o tipo do arquivo define o kind", async () => {
    const u = await seedUser(pool);
    const p = await project(u);
    expect(await (await upload(u, p, { type: "video/mp4", name: "b-roll.mp4" })).res.json()).toMatchObject({ kind: "video" });
    expect(await (await upload(u, p, { type: "image/png", name: "logo.png" })).res.json()).toMatchObject({ kind: "image" });
  });

  it("repetir o mesmo envio não duplica (mesmo id, mesmo dono)", async () => {
    const u = await seedUser(pool);
    const p = await project(u);
    const first = await upload(u, p);
    const again = await upload(u, p, { id: first.id });
    expect(again.res.status).toBe(200);
    expect((await pool.query("SELECT count(*)::int c FROM assets WHERE id = $1", [first.id])).rows[0].c).toBe(1);
  });

  it("o nome do arquivo vira parte segura da chave: sem barras, sem '..' e sem caracteres estranhos", async () => {
    const u = await seedUser(pool);
    const p = await project(u);
    const { id } = await upload(u, p, { name: "../../etc/passwd é a música #1?.mp3" });
    const key = (await pool.query("SELECT storage_key FROM assets WHERE id = $1", [id])).rows[0].storage_key as string;
    expect(key.startsWith(`uploads/${u}/`)).toBe(true);
    const file = key.slice(`uploads/${u}/`.length);
    expect(file).not.toMatch(/[\\/]|\.\./);
    expect(file).toMatch(/\.mp3$/);
  });

  it("recusa o que não é áudio, vídeo ou imagem (415), arquivo vazio (422), grande demais (413) e id inválido (422)", async () => {
    const u = await seedUser(pool);
    const p = await project(u);
    expect((await upload(u, p, { type: "text/html", name: "x.html" })).res.status).toBe(415);
    expect((await upload(u, p, { type: "application/octet-stream" })).res.status).toBe(415);
    expect((await upload(u, p, { body: new Uint8Array(0) })).res.status).toBe(422);
    expect((await upload(u, p, { body: new Uint8Array(11), maxBytes: 10 })).res.status).toBe(413);
    expect((await upload(u, p, { id: "nao-e-uuid" })).res.status).toBe(422);
    expect((await pool.query("SELECT count(*)::int c FROM assets WHERE origin = 'upload'")).rows[0].c).toBe(0);
  });

  it("projeto de outro usuário => 404; sem sessão => 401; id de asset que já é de outro => 409", async () => {
    const u = await seedUser(pool);
    const o = await seedUser(pool);
    const p = await project(u);
    expect((await upload(o, p)).res.status).toBe(404);
    expect((await upload(null, p)).res.status).toBe(401);
    const po = await project(o);
    const theirs = await upload(o, po);
    expect((await upload(u, p, { id: theirs.id })).res.status).toBe(409);
  });
});

describe("armazenamento do plano", () => {
  it("recusa o envio que passa da cota", async () => {
    const userId = await seedUser(pool);
    await pool.query("UPDATE users SET plan_id = 'starter', plan_started_at = now() WHERE id = $1", [userId]);
    const projectId = randomUUID();
    await pool.query("INSERT INTO projects (id, user_id, title, schema_version, revision, doc) VALUES ($1,$2,'t','1.0.0',1,'{}')", [projectId, userId]);
    await pool.query("INSERT INTO assets (user_id, kind, origin, storage_key, size_bytes) VALUES ($1,'video','upload',$2,$3)", [userId, `${userId}/x`, 4 * 1024 ** 3 - 2]);
    const cookie = `${SESSION_COOKIE}=${await sealSession({ userId, role: "user" }, SECRET)}`;
    const res = await handleUploadAsset(
      new Request(`http://x/?id=${randomUUID()}&name=a.mp3`, { method: "POST", headers: { cookie, "content-type": "audio/mpeg" }, body: new Blob(["abc"]) }),
      projectId, { pool, s3: new MemoryS3(), secret: SECRET },
    );
    expect(res.status).toBe(413);
    expect(((await res.json()) as { error: string }).error).toContain("armazenamento");
  });
});
