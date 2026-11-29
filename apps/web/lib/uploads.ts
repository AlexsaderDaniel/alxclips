import type { Pool } from "pg";
import { planState, storageLeft, TRIAL_NOT_STARTED } from "@alx/credits";
import type { S3Like } from "@alx/storage";
import { guard, isUuid, json } from "./http";
import { requireUser } from "./session";

export type UploadDeps = { pool: Pool; s3: S3Like; secret?: string; maxBytes?: number };

const MIME_EXT: Record<string, string> = { "audio/mpeg": "mp3", "audio/wav": "wav", "audio/mp4": "m4a", "audio/ogg": "ogg", "video/mp4": "mp4", "video/webm": "webm", "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };

const kindOf = (mime: string): "audio" | "video" | "image" | null => (mime.startsWith("audio/") ? "audio" : mime.startsWith("video/") ? "video" : mime.startsWith("image/") ? "image" : null);

/** Parte do nome que vai na chave de armazenamento: só letras e números, sem barras nem acentos; a extensão vem do nome (ou do tipo). */
function safeName(name: string, mime: string): { base: string; ext: string } {
  const ext = (/\.([a-z0-9]{1,5})$/i.exec(name)?.[1] ?? MIME_EXT[mime] ?? "bin").toLowerCase();
  const base = name
    .replace(/\.[a-z0-9]{1,5}$/i, "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return { base: base || "arquivo", ext };
}

/**
 * Importar mídia no editor: o arquivo (áudio, vídeo ou imagem) vai para o armazenamento do usuário e vira um asset do projeto.
 * O `id` é o da mídia no editor, para o conversor reconhecer os clipes que a usam. Repetir o mesmo envio não duplica.
 * O projeto (JSON) é atualizado pelo próprio editor ao salvar; aqui só guardamos o arquivo e o registro.
 */
export function handleUploadAsset(req: Request, projectId: string, d: UploadDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    if (!isUuid(projectId) || !(await d.pool.query("SELECT 1 FROM projects WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL", [projectId, s.userId])).rowCount) {
      return json(404, { error: "Projeto não encontrado." });
    }
    const q = new URL(req.url).searchParams;
    const id = q.get("id") ?? "";
    if (!isUuid(id)) return json(422, { error: "Identificador da mídia inválido." });
    const mime = (req.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
    const kind = kindOf(mime);
    if (!kind) return json(415, { error: "Só dá para importar áudio, vídeo ou imagem." });
    const max = d.maxBytes ?? Number(process.env.UPLOAD_MAX_MB ?? 100) * 1024 * 1024;
    if (Number(req.headers.get("content-length") ?? 0) > max) return json(413, { error: `O arquivo passa do limite de ${Math.round(max / 1024 / 1024)} MB.` });

    const existing = (await d.pool.query("SELECT user_id, storage_key FROM assets WHERE id = $1", [id])).rows[0];
    if (existing) {
      if (existing.user_id !== s.userId) return json(409, { error: "Essa mídia já existe." });
      return json(200, { assetId: id, kind, storageKey: existing.storage_key, url: `/api/assets/${id}/file` }); // repetição do mesmo envio
    }
    const plan = await planState(d.pool, s.userId);
    if (plan?.ended) return json(403, { error: plan.notStarted ? TRIAL_NOT_STARTED : "Seu teste ou assinatura terminou, então não dá para enviar arquivos. Veja a tela Planos." });
    const body = new Uint8Array(await req.arrayBuffer());
    if (!body.length) return json(422, { error: "O arquivo está vazio." });
    if (body.length > max) return json(413, { error: `O arquivo passa do limite de ${Math.round(max / 1024 / 1024)} MB.` });

    if (plan && body.length > storageLeft(plan)) return json(413, { error: "Não cabe no armazenamento do seu plano. Exclua cortes ou espere os prazos." });

    const { base, ext } = safeName(q.get("name") ?? "", mime);
    const key = `uploads/${s.userId}/${base}-${id.slice(0, 8)}.${ext}`;
    const dur = Number(q.get("durationMs"));
    await d.s3.put(key, Buffer.from(body));
    await d.pool.query(
      "INSERT INTO assets (id, project_id, user_id, kind, origin, storage_key, size_bytes, duration_ms) VALUES ($1,$2,$3,$4,'upload',$5,$6,$7)",
      [id, projectId, s.userId, kind, key, body.length, Number.isFinite(dur) && dur > 0 ? Math.round(dur) : null],
    );
    return json(201, { assetId: id, kind, storageKey: key, url: `/api/assets/${id}/file` });
  });
}
