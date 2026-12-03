import type { Pool } from "pg";
import { ASPECTS, InvalidProjectError, type Aspect } from "@alx/project";
import { guard, isUuid, json, readJson } from "./http";
import { createBlankProject, listVersions, ProjectNotFoundError, RevisionConflictError, restoreVersion, saveProject } from "./projects";
import { requireUser } from "./session";

export type ProjectDeps = { pool: Pool; secret?: string };

/** Teto do documento no salvamento (PUT): muito acima de um projeto real; corpo maior que isso só serve para travar o servidor. */
export const MAX_PROJECT_BYTES = 5 * 1024 * 1024;

const NOT_FOUND = () => json(404, { error: "Projeto não encontrado." });

/** Traduz os erros de domínio em respostas HTTP. */
function mapError(err: unknown): Response {
  if (err instanceof ProjectNotFoundError) return NOT_FOUND();
  if (err instanceof RevisionConflictError) return json(409, { error: "Este projeto foi alterado em outra aba. Recarregue para continuar." });
  if (err instanceof InvalidProjectError) return json(422, { error: "Projeto inválido.", details: err.errors });
  throw err;
}

/** "Criar projeto": cria um projeto em branco (na proporção do corpo, padrão 9:16) e devolve o id para abrir no editor. */
export function handleCreateProject(req: Request, d: ProjectDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    const aspect = (await readJson(req))?.aspect ?? "9:16";
    if (!ASPECTS.includes(aspect as Aspect)) return json(422, { error: "Proporção inválida." });
    return json(201, await createBlankProject(d.pool, s.userId, aspect as Aspect));
  });
}

export function handleGetProject(req: Request, projectId: string, d: ProjectDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    if (!isUuid(projectId)) return NOT_FOUND();
    const r = (await d.pool.query("SELECT doc, revision FROM projects WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL", [projectId, s.userId])).rows[0];
    return r ? json(200, { doc: r.doc, revision: r.revision }) : NOT_FOUND();
  });
}

export function handleSaveProject(req: Request, projectId: string, d: ProjectDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    if (!isUuid(projectId)) return NOT_FOUND();
    const ifMatch = req.headers.get("if-match");
    const expected = ifMatch !== null && /^\d+$/.test(ifMatch) ? Number(ifMatch) : null;
    if (expected === null) return json(428, { error: "Informe a revisão atual no cabeçalho If-Match." });
    const doc = await readJson(req, MAX_PROJECT_BYTES);
    try {
      return json(200, await saveProject(d.pool, s.userId, projectId, doc, expected));
    } catch (err) {
      return mapError(err);
    }
  });
}

/** Só o nome exibido do projeto; o documento (e a revisão) não mudam. */
export function handleRenameProject(req: Request, projectId: string, d: ProjectDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    if (!isUuid(projectId)) return NOT_FOUND();
    const title = (await readJson(req))?.title;
    const t = typeof title === "string" ? title.trim() : "";
    if (!t || t.length > 120) return json(422, { error: "Dê ao projeto um nome de 1 a 120 caracteres." });
    const r = await d.pool.query("UPDATE projects SET title = $3 WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL", [projectId, s.userId, t]);
    return r.rowCount ? json(200, { title: t }) : NOT_FOUND();
  });
}

/**
 * Excluir na aba Projetos. Projeto que veio de um corte só sai da lista (shelved_at): o corte, o vídeo e o projeto continuam,
 * e dá para abri-lo de novo pelo Cortes. Projeto criado em branco some de vez e os arquivos enviados expiram na hora (o faxineiro apaga).
 */
export function handleDeleteProject(req: Request, projectId: string, d: ProjectDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    if (!isUuid(projectId)) return NOT_FOUND();
    const client = await d.pool.connect();
    try {
      await client.query("BEGIN");
      const p = (await client.query("SELECT moment_id FROM projects WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL FOR UPDATE", [projectId, s.userId])).rows[0];
      if (!p) {
        await client.query("ROLLBACK");
        return NOT_FOUND();
      }
      if (p.moment_id) {
        await client.query("UPDATE projects SET shelved_at = COALESCE(shelved_at, now()) WHERE id = $1", [projectId]);
      } else {
        await client.query("UPDATE projects SET deleted_at = now() WHERE id = $1", [projectId]);
        for (const table of ["assets", "exports"]) await client.query(`UPDATE ${table} SET expires_at = now() WHERE project_id = $1 AND deleted_at IS NULL`, [projectId]);
      }
      await client.query("COMMIT");
      return json(200, { ok: true });
    } catch (err) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  });
}

export function handleListVersions(req: Request, projectId: string, d: ProjectDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    if (!isUuid(projectId)) return NOT_FOUND();
    try {
      return json(200, await listVersions(d.pool, s.userId, projectId));
    } catch (err) {
      return mapError(err);
    }
  });
}

export function handleRestoreVersion(req: Request, projectId: string, rev: string, d: ProjectDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    if (!isUuid(projectId) || !/^\d+$/.test(rev)) return NOT_FOUND();
    try {
      return json(200, await restoreVersion(d.pool, s.userId, projectId, Number(rev)));
    } catch (err) {
      return mapError(err);
    }
  });
}
