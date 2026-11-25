import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { ASPECTS, InvalidProjectError, validateProject, type Aspect, type Project } from "@alx/project";
import { formatFrom } from "./export-format";

export class RevisionConflictError extends Error {
  constructor() {
    super("O projeto foi alterado em outro lugar (revisão desatualizada).");
    this.name = "RevisionConflictError";
  }
}
export class ProjectNotFoundError extends Error {
  constructor() {
    super("Projeto não encontrado.");
    this.name = "ProjectNotFoundError";
  }
}

const VERSION_EVERY_SEC = 60;

/** Documento de um projeto novo, sem mídia: uma trilha de vídeo vazia, na proporção escolhida (padrão vertical, o formato do ALXclips; lado menor 1080, 30 fps). O formato muda depois no botão Resolução do editor. */
export function blankProject(id: string, now: Date = new Date(), aspect: Aspect = "9:16"): Project {
  return {
    schemaVersion: "1.0.0",
    minReaderVersion: "1.0.0",
    id,
    revision: 1,
    format: formatFrom(aspect, 1080, 30),
    assets: [],
    tracks: [{ id: "t_video", kind: "video", name: "Vídeo", muted: false, locked: false, clips: [] }],
    meta: { createdBy: { kind: "user", actor: "web" }, createdAt: now.toISOString(), origin: { kind: "manual" } },
  };
}

/** "Criar projeto": projeto vazio para abrir direto no editor e importar a mídia lá (sem passar por um corte). */
export async function createBlankProject(pool: Pool, userId: string, aspect: Aspect = "9:16"): Promise<{ id: string }> {
  const id = randomUUID();
  const doc = JSON.stringify(blankProject(id, new Date(), aspect));
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("INSERT INTO projects (id, user_id, title, schema_version, revision, doc) VALUES ($1,$2,'Novo projeto','1.0.0',1,$3)", [id, userId, doc]);
    await client.query("INSERT INTO project_versions (project_id, revision, schema_version, doc, created_by_kind) VALUES ($1,1,'1.0.0',$2,'user')", [id, doc]);
    await client.query("COMMIT");
    return { id };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

async function assertOwner(pool: Pick<Pool, "query">, userId: string, projectId: string): Promise<void> {
  const r = await pool.query("SELECT 1 FROM projects WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL", [projectId, userId]);
  if (!r.rowCount) throw new ProjectNotFoundError();
}

/** Salvamento otimista: só grava se a revisão esperada ainda é a atual. */
export async function saveProject(
  pool: Pool,
  userId: string,
  projectId: string,
  doc: unknown,
  expectedRevision: number,
): Promise<{ revision: number }> {
  const v = validateProject(doc);
  if (!v.ok) throw new InvalidProjectError(v.errors);
  if (v.project.id !== projectId) throw new InvalidProjectError([{ code: "schema", path: "/id", message: "o id do documento não é o do projeto" }]);

  const revision = expectedRevision + 1;
  const next = { ...v.project, revision };
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const r = await client.query(
      `UPDATE projects SET doc = $4, revision = $5, schema_version = $6, updated_at = now(), shelved_at = NULL, edited_at = COALESCE(edited_at, now())
       WHERE id = $1 AND user_id = $2 AND revision = $3 AND deleted_at IS NULL RETURNING revision`,
      [projectId, userId, expectedRevision, JSON.stringify(next), revision, next.schemaVersion],
    );
    if (!r.rowCount) {
      await client.query("ROLLBACK");
      await assertOwner(pool, userId, projectId);
      throw new RevisionConflictError();
    }
    // no máximo uma versão por minuto: o histórico não vira um registro de cada tecla
    await client.query(
      `INSERT INTO project_versions (project_id, revision, schema_version, doc, created_by_kind)
       SELECT $1, $2, $3, $4, 'user'
       WHERE NOT EXISTS (SELECT 1 FROM project_versions WHERE project_id = $1 AND created_at > now() - make_interval(secs => $5))`,
      [projectId, revision, next.schemaVersion, JSON.stringify(next), VERSION_EVERY_SEC],
    );
    await client.query("COMMIT");
    return { revision };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

export async function listVersions(
  pool: Pool,
  userId: string,
  projectId: string,
): Promise<{ revision: number; createdAt: string; createdByKind: string }[]> {
  await assertOwner(pool, userId, projectId);
  const rows = (
    await pool.query(
      "SELECT revision, created_at, created_by_kind FROM project_versions WHERE project_id = $1 ORDER BY revision DESC LIMIT 200",
      [projectId],
    )
  ).rows;
  return rows.map((r) => ({ revision: r.revision, createdAt: new Date(r.created_at).toISOString(), createdByKind: r.created_by_kind }));
}

/** Volta a uma versão antiga criando uma revisão nova (a história não é reescrita). */
export async function restoreVersion(pool: Pool, userId: string, projectId: string, revision: number): Promise<{ revision: number }> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const p = (
      await client.query("SELECT revision FROM projects WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL FOR UPDATE", [projectId, userId])
    ).rows[0];
    if (!p) throw new ProjectNotFoundError();
    const old = (await client.query("SELECT doc, schema_version FROM project_versions WHERE project_id = $1 AND revision = $2", [projectId, revision])).rows[0];
    if (!old) throw new ProjectNotFoundError();
    const next = p.revision + 1;
    const doc = { ...old.doc, id: projectId, revision: next };
    await client.query("UPDATE projects SET doc = $2, revision = $3, schema_version = $4, updated_at = now() WHERE id = $1", [
      projectId, JSON.stringify(doc), next, old.schema_version,
    ]);
    await client.query(
      "INSERT INTO project_versions (project_id, revision, schema_version, doc, created_by_kind) VALUES ($1,$2,$3,$4,'user') ON CONFLICT DO NOTHING",
      [projectId, next, old.schema_version, JSON.stringify(doc)],
    );
    await client.query("COMMIT");
    return { revision: next };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}
