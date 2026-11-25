import type { Pool } from "pg";
import { getBalance, minutesUsedThisMonth } from "@alx/credits";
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
    const s = await requireUser(req, d.secret);
    const rows = (
      await d.pool.query(
        `SELECT p.id, p.title, floor(extract(epoch FROM p.updated_at)*1000)::bigint AS updated_at, p.doc,
                mo.channel_login, m.reason, (p.moment_id IS NOT NULL) AS has_clip,
                EXISTS (SELECT 1 FROM exports e WHERE e.project_id = p.id AND e.state = 'done') AS exported,
                (SELECT a.id FROM assets a WHERE a.project_id = p.id AND a.kind = 'video' AND a.deleted_at IS NULL ORDER BY a.created_at LIMIT 1) AS asset_id
         FROM projects p
         LEFT JOIN moments m ON m.id = p.moment_id
         LEFT JOIN monitors mo ON mo.id = m.monitor_id
         WHERE p.user_id = $1 AND p.deleted_at IS NULL AND p.shelved_at IS NULL AND m.state IS DISTINCT FROM 'discarded'
           AND (p.moment_id IS NULL OR p.edited_at IS NOT NULL OR EXISTS (SELECT 1 FROM exports e WHERE e.project_id = p.id AND e.state = 'done'))
         ORDER BY p.updated_at DESC, p.id LIMIT 200`,
        [s.userId],
      )
    ).rows;
    return json(
      200,
      rows.map((r) => {
        const clip = (r.doc as { tracks?: { clips: { type: string; inMs: number; outMs: number }[] }[] }).tracks?.[0]?.clips.find((c) => c.type === "media");
        return {
          id: r.id,
          title: r.title,
          updatedAt: Number(r.updated_at),
          channelLogin: r.channel_login ?? null,
          reason: r.reason ?? null,
          hasClip: r.has_clip,
          assetId: r.asset_id ?? null,
          durationMs: clip ? clip.outMs - clip.inMs : 0,
          state: r.exported ? "exported" : "draft",
        };
      }),
    );
  });
}

/** Saldo, uso do plano e extrato (últimos 100 lançamentos, com o saldo depois de cada um). */
export function handleLedger(req: Request, d: Deps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d.secret);
    const plan = (
      await d.pool.query(`SELECT p.name, p.included_monitor_minutes, p.storage_gb FROM users u JOIN plans p ON p.id = u.plan_id WHERE u.id = $1`, [s.userId])
    ).rows[0];
    const balance = await getBalance(d.pool, s.userId);
    const minutes = await minutesUsedThisMonth(d.pool, s.userId, new Date());
    const bytes = Number(
      (await d.pool.query("SELECT COALESCE(SUM(size_bytes),0)::bigint AS b FROM assets WHERE user_id = $1 AND deleted_at IS NULL", [s.userId])).rows[0].b,
    );
    const rows = (
      await d.pool.query(
        `SELECT l.id, l.delta, l.reason, floor(extract(epoch FROM l.created_at)*1000)::bigint AS at,
                CASE l.ref_type
                  WHEN 'export' THEN (SELECT p.title FROM exports e JOIN projects p ON p.id = e.project_id WHERE e.id = l.ref_id)
                  WHEN 'monitor' THEN (SELECT '@' || m.channel_login FROM monitors m WHERE m.id = l.ref_id)
                END AS ref
         FROM credit_ledger l WHERE l.user_id = $1 ORDER BY l.created_at DESC, l.id DESC LIMIT 100`,
        [s.userId],
      )
    ).rows;
    let running = balance;
    const entries = rows.map((r) => {
      const e = { id: Number(r.id), at: Number(r.at), delta: r.delta as number, reason: r.reason as string, ref: (r.ref as string | null) ?? null, balance: running };
      running -= e.delta;
      return e;
    });
    return json(200, {
      balance,
      plan: { name: plan.name, includedHours: Math.round(plan.included_monitor_minutes / 60), storageGb: plan.storage_gb },
      usedHours: Math.round((minutes / 60) * 10) / 10,
      storageUsedGb: Math.round((bytes / 1024 ** 3) * 10) / 10,
      entries,
    });
  });
}
