import type { Pool } from "pg";
import { InvalidProjectError } from "@alx/project";
import { guard, isUuid, json, readJson } from "./http";
import { listVersions, ProjectNotFoundError, RevisionConflictError, restoreVersion, saveProject } from "./projects";
import { requireUser } from "./session";

export type ProjectDeps = { pool: Pool; secret?: string };

const NOT_FOUND = () => json(404, { error: "Projeto não encontrado." });

/** Traduz os erros de domínio em respostas HTTP. */
function mapError(err: unknown): Response {
  if (err instanceof ProjectNotFoundError) return NOT_FOUND();
  if (err instanceof RevisionConflictError) return json(409, { error: "Este projeto foi alterado em outra aba. Recarregue para continuar." });
  if (err instanceof InvalidProjectError) return json(422, { error: "Projeto inválido.", details: err.errors });
  throw err;
}

export function handleGetProject(req: Request, projectId: string, d: ProjectDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d.secret);
    if (!isUuid(projectId)) return NOT_FOUND();
    const r = (await d.pool.query("SELECT doc, revision FROM projects WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL", [projectId, s.userId])).rows[0];
    return r ? json(200, { doc: r.doc, revision: r.revision }) : NOT_FOUND();
  });
}

export function handleSaveProject(req: Request, projectId: string, d: ProjectDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d.secret);
    if (!isUuid(projectId)) return NOT_FOUND();
    const ifMatch = req.headers.get("if-match");
    const expected = ifMatch !== null && /^\d+$/.test(ifMatch) ? Number(ifMatch) : null;
    if (expected === null) return json(428, { error: "Informe a revisão atual no cabeçalho If-Match." });
    const doc = await readJson(req);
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
    const s = await requireUser(req, d.secret);
    if (!isUuid(projectId)) return NOT_FOUND();
    const title = (await readJson(req))?.title;
    const t = typeof title === "string" ? title.trim() : "";
    if (!t || t.length > 120) return json(422, { error: "Dê ao projeto um nome de 1 a 120 caracteres." });
    const r = await d.pool.query("UPDATE projects SET title = $3 WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL", [projectId, s.userId, t]);
    return r.rowCount ? json(200, { title: t }) : NOT_FOUND();
  });
}

export function handleListVersions(req: Request, projectId: string, d: ProjectDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d.secret);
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
    const s = await requireUser(req, d.secret);
    if (!isUuid(projectId) || !/^\d+$/.test(rev)) return NOT_FOUND();
    try {
      return json(200, await restoreVersion(d.pool, s.userId, projectId, Number(rev)));
    } catch (err) {
      return mapError(err);
    }
  });
}
