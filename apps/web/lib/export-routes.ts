import { TRIAL_NOT_STARTED } from "@alx/credits";
import { createExport, exportDownload, exportStatus, type ExportDeps } from "@alx/exports";
import { ASPECTS, EXPORT_QUALITIES, type Aspect, type ExportQuality } from "@alx/project";
import { guard, isUuid, json, readJson } from "./http";
import { requireUser } from "./session";

export type ExportRouteDeps = ExportDeps & { secret?: string };

const ERRORS: Record<string, { status: number; text: string }> = {
  not_found: { status: 404, text: "Projeto não encontrado." },
  invalid: { status: 422, text: "Esse projeto tem um problema e não pode ser exportado." },
  empty: { status: 422, text: "O projeto não tem nenhum clipe para exportar." },
  aspect_mismatch: { status: 422, text: "O formato escolhido é diferente do formato do projeto." },
  insufficient_credits: { status: 402, text: "Créditos insuficientes para exportar." },
  suspended: { status: 403, text: "Sua conta está suspensa." },
  plan_ended: { status: 403, text: "Seu teste ou assinatura terminou, então não dá para exportar. Veja a tela Planos." },
  trial_not_started: { status: 403, text: TRIAL_NOT_STARTED },
  plan_format: { status: 403, text: "Seu plano não exporta nesse formato. Troque para 30 fps (ou 1080p) no botão Resolução." },
  storage_full: { status: 403, text: "O armazenamento do seu plano está cheio. Exclua cortes ou espere os prazos." },
  paused: { status: 403, text: "Exportações pausadas por limite de custo. Fale com o administrador." },
  queue_unavailable: { status: 503, text: "A fila de exportação está indisponível agora. Seus créditos foram devolvidos; tente de novo." },
};

export function handleCreateExport(req: Request, projectId: string, d: ExportRouteDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    if (!isUuid(projectId)) return json(404, { error: ERRORS.not_found!.text });
    const body = await readJson(req);
    const aspect = body?.aspect as Aspect;
    if (!ASPECTS.includes(aspect)) return json(422, { error: "Escolha o formato 9:16, 16:9, 1:1 ou 4:5." });
    const quality = body?.quality as ExportQuality | undefined;
    if (quality !== undefined && !EXPORT_QUALITIES.includes(quality)) return json(422, { error: "Escolha a qualidade rápida, equilibrada ou alta." });
    const r = await createExport(d, s.userId, projectId, aspect, quality);
    if (!r.ok) {
      const e = ERRORS[r.error] ?? { status: 400, text: "Não foi possível exportar." };
      return json(e.status, { error: e.text, code: r.error });
    }
    return json(r.duplicate ? 200 : 202, { exportId: r.exportId, estimateCredits: r.estimateCredits, state: r.state });
  });
}

export function handleExportStatus(req: Request, exportId: string, d: ExportRouteDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    const st = await exportStatus(d.pool, s.userId, exportId);
    return st ? json(200, st) : json(404, { error: "Exportação não encontrada." });
  });
}

/** Redireciona ao link assinado (10 min) do MP4 pronto. */
export function handleExportDownload(req: Request, exportId: string, d: ExportRouteDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    const r = await exportDownload(d.pool, d.s3, s.userId, exportId);
    if ("error" in r) {
      if (r.error === "expired") return json(410, { error: "O prazo de 7 dias desse vídeo acabou. Exporte de novo, se o corte ainda existir." });
      return r.error === "not_ready" ? json(409, { error: "A exportação ainda não terminou." }) : json(404, { error: "Exportação não encontrada." });
    }
    return new Response(null, { status: 302, headers: { location: r.url } });
  });
}
