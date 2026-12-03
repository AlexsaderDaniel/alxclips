import { Ajv2020 } from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import schema from "../schema/projeto.v1.schema.json" with { type: "json" };
import type { Clip, Project } from "./types";

export type ProjectErrorCode = "schema" | "clip_range" | "clip_overlap" | "asset_missing";
export type ProjectError = { code: ProjectErrorCode; path: string; message: string };
export type ValidateResult = { ok: true; project: Project } | { ok: false; errors: ProjectError[] };

// Sem allErrors: o documento vem do navegador, e com allErrors cada item inválido gerava um objeto de erro por propriedade (milhões num corpo grande). Para no primeiro erro.
const ajv = new Ajv2020({ strict: true });
addFormats.default(ajv);
const validateSchema = ajv.compile(schema);
/** Os erros voltam na resposta 422: nunca mais que isso, por maior que seja o documento. */
const MAX_ERRORS = 50;

/** Fim do clipe na linha do tempo, em ms. */
export function clipEndMs(c: Clip): number {
  if (c.type === "media") return c.startMs + Math.round((c.outMs - c.inMs) / (c.speed ?? 1));
  return c.startMs + c.durationMs;
}

export function validateProject(doc: unknown): ValidateResult {
  if (!validateSchema(doc)) {
    return {
      ok: false,
      errors: (validateSchema.errors ?? []).map((e) => ({
        code: "schema" as const,
        path: e.instancePath || "/",
        message: e.message ?? "inválido",
      })),
    };
  }
  const p = doc as unknown as Project;
  const errors: ProjectError[] = [];
  const assetIds = new Set(p.assets.map((a) => a.id));
  p.tracks.forEach((t, ti) => {
    t.clips.forEach((c, ci) => {
      const path = `/tracks/${ti}/clips/${ci}`;
      if (c.type === "media") {
        if (c.outMs <= c.inMs) errors.push({ code: "clip_range", path, message: "outMs deve ser maior que inMs" });
        if (!assetIds.has(c.assetId)) errors.push({ code: "asset_missing", path, message: `asset "${c.assetId}" não existe` });
      }
    });
    const sorted = t.clips
      .map((c, ci) => ({ c, ci }))
      .sort((a, b) => a.c.startMs - b.c.startMs || a.ci - b.ci);
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1]!;
      const cur = sorted[i]!;
      if (cur.c.startMs < clipEndMs(prev.c)) {
        errors.push({
          code: "clip_overlap",
          path: `/tracks/${ti}/clips/${cur.ci}`,
          message: `sobrepõe o clipe "${prev.c.id}" na mesma trilha`,
        });
      }
    }
  });
  return errors.length ? { ok: false, errors: errors.slice(0, MAX_ERRORS) } : { ok: true, project: p };
}
