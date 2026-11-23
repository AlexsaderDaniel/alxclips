import { validateProject, type ProjectError } from "./validate";
import type { Project } from "./types";

export const PROJECT_READER_VERSION = "1.0.0";

export class UnsupportedProjectVersionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnsupportedProjectVersionError";
  }
}

export class InvalidProjectError extends Error {
  constructor(public errors: ProjectError[]) {
    super(`Projeto inválido: ${errors.map((e) => `${e.path} ${e.message}`).join("; ")}`);
    this.name = "InvalidProjectError";
  }
}

function parts(v: unknown): [number, number, number] | null {
  if (typeof v !== "string") return null;
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

function cmp(a: [number, number, number], b: [number, number, number]): number {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return (a[i] as number) - (b[i] as number);
  return 0;
}

/** Lê um projeto de qualquer origem: confere versões antes do schema, depois valida. */
export function readProject(raw: unknown): Project {
  const doc = raw as { schemaVersion?: unknown; minReaderVersion?: unknown } | null;
  const sv = parts(doc?.schemaVersion);
  const mr = parts(doc?.minReaderVersion);
  const reader = parts(PROJECT_READER_VERSION) as [number, number, number];
  if (sv && sv[0] !== reader[0]) {
    throw new UnsupportedProjectVersionError(`schemaVersion ${doc?.schemaVersion} não é suportado (leitor ${PROJECT_READER_VERSION})`);
  }
  if (mr && cmp(mr, reader) > 0) {
    throw new UnsupportedProjectVersionError(`o projeto exige leitor ${doc?.minReaderVersion}; este é ${PROJECT_READER_VERSION}`);
  }
  const r = validateProject(raw);
  if (!r.ok) throw new InvalidProjectError(r.errors);
  return r.project;
}
