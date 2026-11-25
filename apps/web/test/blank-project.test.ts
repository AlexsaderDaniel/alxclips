import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { readProject, validateProject } from "@alx/project";
import { toOpenReel } from "@alx/openreel-adapter";
import { handleCreateProject } from "../lib/project-routes";
import { handleListProjects } from "../lib/account";
import { blankProject, createBlankProject } from "../lib/projects";
import { sealSession, SESSION_COOKIE } from "../lib/session";

const SECRET = "s".repeat(40);
let pool: Pool;
beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
});
afterAll(async () => {
  await pool.end();
});
beforeEach(async () => {
  await pool.query("TRUNCATE users CASCADE");
});

const post = async (u: string | null, body: unknown = {}) => {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (u) headers.cookie = `${SESSION_COOKIE}=${await sealSession({ userId: u, role: "user" }, SECRET)}`;
  return handleCreateProject(new Request("http://x/", { method: "POST", headers, body: JSON.stringify(body) }), { pool, secret: SECRET });
};

describe("projeto em branco (criar projeto sem abrir um corte)", () => {
  it("o documento é válido, vertical 1080x1920 a 30 fps, sem mídia e com a trilha de vídeo vazia", () => {
    const doc = blankProject(randomUUID(), new Date("2026-11-25T12:00:00Z"));
    const v = validateProject(doc);
    expect(v.ok).toBe(true);
    expect(doc.format).toEqual({ aspect: "9:16", width: 1080, height: 1920, fps: 30 });
    expect(doc.assets).toEqual([]);
    expect(doc.tracks.map((t) => [t.kind, t.clips.length])).toEqual([["video", 0]]);
    expect(doc.meta.origin?.kind).toBe("manual");
  });

  it("a proporção escolhida vira o formato (lado menor 1080, 30 fps)", () => {
    const f = (a: "9:16" | "16:9" | "1:1" | "4:5") => blankProject(randomUUID(), new Date(), a).format;
    expect(f("16:9")).toEqual({ aspect: "16:9", width: 1920, height: 1080, fps: 30 });
    expect(f("1:1")).toEqual({ aspect: "1:1", width: 1080, height: 1080, fps: 30 });
    expect(f("4:5")).toEqual({ aspect: "4:5", width: 1080, height: 1350, fps: 30 });
    for (const a of ["9:16", "16:9", "1:1", "4:5"] as const) expect(validateProject(blankProject(randomUUID(), new Date(), a)).ok).toBe(true);
  });

  it("o editor abre o documento em branco (sem itens nem clipes)", () => {
    const or = toOpenReel(readProject(blankProject(randomUUID())));
    expect(or.mediaLibrary.items).toEqual([]);
    expect(or.timeline.tracks.flatMap((t) => t.clips)).toEqual([]);
  });

  it("createBlankProject grava o projeto do usuário na revisão 1, com a versão 1 no histórico", async () => {
    const u = await seedUser(pool);
    const { id } = await createBlankProject(pool, u);
    const row = (await pool.query("SELECT user_id, title, revision, moment_id, doc FROM projects WHERE id = $1", [id])).rows[0];
    expect(row).toMatchObject({ user_id: u, title: "Novo projeto", revision: 1, moment_id: null });
    expect(row.doc.id).toBe(id);
    expect((await pool.query("SELECT revision FROM project_versions WHERE project_id = $1", [id])).rows).toEqual([{ revision: 1 }]);
  });
});

describe("POST /api/projects", () => {
  it("cria e devolve o id (201); sem sessão => 401", async () => {
    const u = await seedUser(pool);
    const res = await post(u);
    expect(res.status).toBe(201);
    const { id } = await res.json();
    expect((await pool.query("SELECT 1 FROM projects WHERE id = $1 AND user_id = $2", [id, u])).rowCount).toBe(1);
    expect((await post(null)).status).toBe(401);
  });

  it("usa a proporção do corpo; sem proporção fica 9:16; proporção desconhecida => 422 e nada é criado", async () => {
    const u = await seedUser(pool);
    const formatOf = async (res: Response) => (await pool.query("SELECT doc->'format' AS f FROM projects WHERE id = $1", [(await res.json()).id])).rows[0].f;
    expect(await formatOf(await post(u, { aspect: "16:9" }))).toMatchObject({ aspect: "16:9", width: 1920, height: 1080 });
    expect(await formatOf(await post(u, { aspect: "4:5" }))).toMatchObject({ aspect: "4:5", width: 1080, height: 1350 });
    expect(await formatOf(await post(u, {}))).toMatchObject({ aspect: "9:16", width: 1080, height: 1920 });
    const before = (await pool.query("SELECT count(*)::int AS n FROM projects")).rows[0].n;
    const bad = await post(u, { aspect: "21:9" });
    expect(bad.status).toBe(422);
    expect((await pool.query("SELECT count(*)::int AS n FROM projects")).rows[0].n).toBe(before);
  });

  it("o projeto em branco aparece na lista de Projetos, com duração 0 e como rascunho", async () => {
    const u = await seedUser(pool);
    const { id } = await (await post(u)).json();
    const c = await sealSession({ userId: u, role: "user" }, SECRET);
    const list = await (await handleListProjects(new Request("http://x/", { headers: { cookie: `${SESSION_COOKIE}=${c}` } }), { pool, secret: SECRET })).json();
    expect(list).toEqual([expect.objectContaining({ id, title: "Novo projeto", durationMs: 0, state: "draft", assetId: null })]);
  });
});
