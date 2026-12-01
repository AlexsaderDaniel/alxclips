import type { Pool } from "pg";
import { getBalance, planState } from "@alx/credits";
import { clipEndMs, type Track } from "@alx/project";
import { guard, json } from "./http";
import { requireUser } from "./session";

type Deps = { pool: Pool; secret?: string };

/**
 * Projetos do usuário (mais recentes primeiro) para a tela Projetos. "Exportado" = tem ao menos uma exportação concluída.
 * Só entra na lista o projeto que foi para o editor: criado em branco, salvo pelo editor (edited_at) ou exportado. O corte que só foi aprovado
 * (mesmo com o início/fim ajustado pela aba Cortes, que também sobe a revisão) fica em Cortes; "Excluir" aqui (shelved_at) tira da lista sem apagar o corte, e salvar uma edição nova traz o projeto de volta.
 */
export function handleListProjects(req: Request, d: Deps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    const rows = (
      await d.pool.query(
        `SELECT p.id, p.title, floor(extract(epoch FROM p.updated_at)*1000)::bigint AS updated_at, p.doc,
                mo.channel_login, m.reason, (p.moment_id IS NOT NULL) AS has_clip,
                x.id AS export_id, floor(extract(epoch FROM x.expires_at)*1000)::bigint AS export_expires,
                (SELECT a.id FROM assets a WHERE a.project_id = p.id AND a.kind = 'video' AND a.deleted_at IS NULL ORDER BY a.created_at LIMIT 1) AS asset_id,
                c.cut_expires,
                (m.deleted_at IS NOT NULL OR (p.moment_id IS NULL AND EXISTS (SELECT 1 FROM assets a WHERE a.project_id = p.id AND a.origin <> 'upload' AND a.expires_at <= now()))) AS expired
         FROM projects p
         LEFT JOIN LATERAL (SELECT e.id, e.expires_at FROM exports e WHERE e.project_id = p.id AND e.state = 'done' AND e.deleted_at IS NULL AND (e.expires_at IS NULL OR e.expires_at > now()) ORDER BY e.created_at DESC LIMIT 1) x ON true
         LEFT JOIN LATERAL (SELECT floor(extract(epoch FROM a.expires_at)*1000)::bigint AS cut_expires FROM assets a
                            WHERE a.project_id = p.id AND a.origin <> 'upload' AND a.deleted_at IS NULL LIMIT 1) c ON true
         LEFT JOIN moments m ON m.id = p.moment_id
         LEFT JOIN monitors mo ON mo.id = m.monitor_id
         WHERE p.user_id = $1 AND p.deleted_at IS NULL AND p.shelved_at IS NULL AND m.state IS DISTINCT FROM 'discarded'
           AND (p.moment_id IS NULL OR p.edited_at IS NOT NULL OR x.id IS NOT NULL) AND (m.deleted_at IS NULL OR x.id IS NOT NULL)
         ORDER BY p.updated_at DESC, p.id LIMIT 200`,
        [s.userId],
      )
    ).rows;
    return json(
      200,
      rows.map((r) => {
        const tracks = (r.doc as { tracks?: Track[] }).tracks ?? [];
        const clip = tracks[0]?.clips.find((c) => c.type === "media");
        // do corte vale o trecho; nos outros projetos (em branco e montagens), a linha do tempo inteira
        const durationMs = r.has_clip ? (clip ? clip.outMs - clip.inMs : 0) : Math.max(0, ...tracks.flatMap((t) => t.clips).map(clipEndMs));
        return {
          id: r.id,
          title: r.title,
          updatedAt: Number(r.updated_at),
          channelLogin: r.channel_login ?? null,
          reason: r.reason ?? null,
          hasClip: r.has_clip,
          assetId: r.asset_id ?? null,
          durationMs,
          state: r.export_id ? "exported" : "draft",
          exportId: r.export_id ?? null,
          exportExpiresAt: r.export_expires ? Number(r.export_expires) : null,
          cutExpiresAt: !r.expired && r.cut_expires ? Number(r.cut_expires) : null,
          expired: !!r.expired, // o corte venceu: só resta baixar o vídeo exportado
        };
      }),
    );
  });
}

/** Saldo, uso do plano e extrato (últimos 100 lançamentos, com o saldo depois de cada um). */
export function handleLedger(req: Request, d: Deps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    const plan = (await planState(d.pool, s.userId))!;
    const balance = await getBalance(d.pool, s.userId);
    const rows = (
      await d.pool.query(
        `SELECT l.id, l.delta, l.reason, floor(extract(epoch FROM l.created_at)*1000)::bigint AS at,
                CASE l.ref_type
                  WHEN 'export' THEN (SELECT p.title FROM exports e JOIN projects p ON p.id = e.project_id WHERE e.id = l.ref_id)
                  WHEN 'monitor' THEN (SELECT '@' || m.channel_login FROM monitors m WHERE m.id = l.ref_id)
                END AS ref,
                -- o motivo escrito pelo admin; os ajustes antigos, sem a chave, são achados por valor e horário
                CASE WHEN l.reason IN ('admin_grant','adjustment') THEN (
                  SELECT a.data->>'note' FROM audit_log a
                  WHERE a.action = 'credits_adjust' AND a.target_id = l.user_id::text
                    AND (a.data->>'key' = l.idempotency_key
                      OR (a.data->>'key' IS NULL AND (a.data->>'amount')::int = l.delta AND abs(extract(epoch FROM a.created_at - l.created_at)) < 10))
                  ORDER BY a.id LIMIT 1) END AS note
         FROM credit_ledger l WHERE l.user_id = $1 ORDER BY l.created_at DESC, l.id DESC LIMIT 100`,
        [s.userId],
      )
    ).rows;
    let running = balance;
    const entries = rows.map((r) => {
      const e = { id: Number(r.id), at: Number(r.at), delta: r.delta as number, reason: r.reason as string, ref: (r.ref as string | null) ?? null, note: (r.note as string | null) ?? null, balance: running };
      running -= e.delta;
      return e;
    });
    return json(200, {
      balance,
      plan: { name: plan.name, kind: plan.kind, includedHours: Math.round(plan.includedMinutes / 60), storageGb: plan.storageGb },
      usedHours: Math.round((plan.usedMinutes / 60) * 10) / 10,
      storageUsedGb: Math.round((plan.storageUsedBytes / 1024 ** 3) * 10) / 10,
      entries,
    });
  });
}
