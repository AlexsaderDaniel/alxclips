import type { Pool } from "pg";
import type { MomentView } from "@alx/db";
import { applyFraming, mainAsset, parseFraming, type Framing, type Project } from "@alx/project";
import { proxyKey, thumbKey, type S3Like } from "@alx/storage";
import { guard, isUuid, json, readJson } from "./http";
import { requireUser } from "./session";
import { makeThumb } from "./make-thumb";

export type MomentDeps = {
  pool: Pool; secret?: string; s3: S3Like; adjustMarginMs: number;
  /** Horas que o vídeo de um corte descartado fica guardado (padrão 1). */
  discardKeepH?: number;
  /** Horas de validade de um corte pendente, devolvidas ao restaurar (padrão 48). */
  pendingTtlH?: number;
};

const STATES = ["pending", "approved", "discarded", "expired"];
const NOT_FOUND = () => json(404, { error: "Corte não encontrado." });

const SELECT_VIEW = `
  SELECT m.id, m.monitor_id, m.score::float AS score, m.reason, m.state,
         floor(extract(epoch FROM m.start_ts) * 1000)::bigint AS s, floor(extract(epoch FROM m.end_ts) * 1000)::bigint AS e,
         mo.channel_login, COALESCE(f.aspect, pr.aspect) AS aspect,
         f.asset_id, f.expires_ms
  FROM moments m JOIN monitors mo ON mo.id = m.monitor_id JOIN cut_profiles pr ON pr.id = mo.profile_id
  LEFT JOIN LATERAL (
    SELECT a.id AS asset_id, floor(extract(epoch FROM a.expires_at) * 1000)::bigint AS expires_ms, p.doc->'format'->>'aspect' AS aspect
    FROM projects p JOIN assets a ON a.project_id = p.id AND a.origin <> 'upload' AND a.deleted_at IS NULL
    WHERE p.moment_id = m.id LIMIT 1
  ) f ON true`;

const toView = (r: Record<string, any>): MomentView => ({
  id: r.id, monitorId: r.monitor_id, score: r.score, reason: r.reason, state: r.state,
  startTs: Number(r.s), endTs: Number(r.e), channelLogin: r.channel_login, aspect: r.aspect, ...(r.asset_id ? { assetId: r.asset_id } : {}), ...(r.expires_ms ? { expiresAt: Number(r.expires_ms) } : {}),
});

export function handleListMoments(req: Request, d: MomentDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    const q = new URL(req.url).searchParams;
    const state = q.get("state");
    const monitorId = q.get("monitorId");
    if (state && !STATES.includes(state)) return json(422, { error: "Estado inválido." });
    if (monitorId && !isUuid(monitorId)) return json(422, { error: "Monitor inválido." });
    const rows = (
      await d.pool.query(
        `${SELECT_VIEW} WHERE mo.user_id = $1 AND m.deleted_at IS NULL AND ($2::text IS NULL OR m.state = $2) AND ($3::uuid IS NULL OR m.monitor_id = $3)
         ORDER BY m.created_at DESC, m.id LIMIT 200`,
        [s.userId, state, monitorId],
      )
    ).rows;
    return json(200, rows.map(toView));
  });
}

type Owned = { id: string; state: string; signals: Record<string, any>; project_id: string | null; asset_id: string | null; asset_deleted: boolean };

async function loadOwned(pool: Pool, userId: string, momentId: string): Promise<Owned | null> {
  if (!isUuid(momentId)) return null;
  const r = (
    await pool.query(
      `SELECT m.id, m.state, m.signals, p.id AS project_id, a.id AS asset_id, (a.deleted_at IS NOT NULL) AS asset_deleted
       FROM moments m JOIN monitors mo ON mo.id = m.monitor_id
       LEFT JOIN projects p ON p.moment_id = m.id LEFT JOIN assets a ON a.project_id = p.id AND a.origin <> 'upload'
       WHERE m.id = $1 AND mo.user_id = $2 AND m.deleted_at IS NULL ORDER BY p.created_at LIMIT 1`,
      [momentId, userId],
    )
  ).rows[0];
  return r ?? null;
}

/** Aprova o corte (já aprovado: nada muda). Roda dentro da transação de quem chama. */
export async function approve(client: Pick<Pool, "query">, userId: string, m: Pick<Owned, "id" | "state" | "signals" | "asset_id">): Promise<void> {
  if (m.state === "approved") return;
  const adj = (m.signals.adjust ?? {}) as { startAdjustMs?: number; endAdjustMs?: number };
  // 7 dias contados da primeira aprovação: descartar, restaurar e aprovar de novo não renova
  const approvedAt = typeof m.signals.approvedAt === "number" ? m.signals.approvedAt : Date.now();
  await client.query("UPDATE moments SET state = 'approved', decided_at = now(), signals = signals || $2::jsonb WHERE id = $1", [m.id, JSON.stringify({ approvedAt })]);
  await client.query("UPDATE assets SET expires_at = GREATEST(to_timestamp($2::double precision / 1000) + interval '7 days', expires_at) WHERE id = $1", [m.asset_id, approvedAt]);
  await client.query(
    `INSERT INTO moment_feedback (moment_id, user_id, decision, start_adjust_ms, end_adjust_ms) VALUES ($1,$2,'approved',$3,$4)`,
    [m.id, userId, adj.startAdjustMs ?? 0, adj.endAdjustMs ?? 0],
  );
}

export function handleApprove(req: Request, momentId: string, d: MomentDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    const m = await loadOwned(d.pool, s.userId, momentId);
    if (!m) return NOT_FOUND();
    if (m.state === "expired") return json(410, { error: "Esse trecho já saiu do buffer." });
    if (!m.project_id || m.asset_deleted) return json(410, { error: "O arquivo desse corte já foi apagado." });
    const client = await d.pool.connect();
    try {
      await client.query("BEGIN");
      await approve(client, s.userId, m);
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
    return json(200, { projectId: m.project_id });
  });
}

export function handleDiscard(req: Request, momentId: string, d: MomentDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    const m = await loadOwned(d.pool, s.userId, momentId);
    if (!m) return NOT_FOUND();
    if (m.state === "discarded") return json(200, { ok: true });
    const client = await d.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("UPDATE moments SET state = 'discarded', decided_at = now() WHERE id = $1", [momentId]);
      // o vídeo fica guardado um pouco para a pessoa poder se arrepender (Restaurar); depois a faxina apaga
      if (m.asset_id) await client.query("UPDATE assets SET expires_at = now() + make_interval(hours => $2) WHERE id = $1 AND deleted_at IS NULL", [m.asset_id, d.discardKeepH ?? 1]);
      // quem aprovou e depois descartou mudou de ideia: vale a última decisão
      await client.query("DELETE FROM moment_feedback WHERE moment_id = $1 AND decision = 'approved'", [momentId]);
      await client.query("INSERT INTO moment_feedback (moment_id, user_id, decision) VALUES ($1,$2,'discarded')", [momentId, s.userId]);
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
    return json(200, { ok: true });
  });
}

/** Arrependeu-se: o corte descartado volta para Pendentes (o vídeo ainda precisa existir). */
export function handleRestoreMoment(req: Request, momentId: string, d: MomentDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    const m = await loadOwned(d.pool, s.userId, momentId);
    if (!m) return NOT_FOUND();
    if (m.state !== "discarded") return json(409, { error: "Só dá para restaurar um corte descartado." });
    if (!m.project_id || !m.asset_id || m.asset_deleted) return json(410, { error: "O vídeo desse corte já foi apagado, então não dá mais para restaurar." });
    const client = await d.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("UPDATE moments SET state = 'pending', decided_at = NULL WHERE id = $1", [momentId]);
      await client.query("UPDATE assets SET expires_at = now() + make_interval(hours => $2) WHERE id = $1 AND deleted_at IS NULL", [m.asset_id, d.pendingTtlH ?? 48]);
      // o descarte foi engano: não conta como voto contra a IA
      await client.query("DELETE FROM moment_feedback WHERE moment_id = $1 AND decision = 'discarded'", [momentId]);
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
    return json(200, { ok: true });
  });
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function handleAdjust(req: Request, momentId: string, d: MomentDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    const m = await loadOwned(d.pool, s.userId, momentId);
    if (!m) return NOT_FOUND();
    const b = await readJson(req);
    if (!b || typeof b.startAdjustMs !== "number" || typeof b.endAdjustMs !== "number" || !Number.isFinite(b.startAdjustMs) || !Number.isFinite(b.endAdjustMs)) {
      return json(422, { error: "Informe startAdjustMs e endAdjustMs em milissegundos." });
    }
    if (!m.project_id || m.asset_deleted || m.state === "expired") return json(410, { error: "O arquivo desse corte não está mais disponível." });
    // para fora, só a folga que o arquivo guarda; para dentro, o quanto quiser (o clipe nunca fica com menos de 1 s)
    const start = Math.max(Math.round(b.startAdjustMs), -d.adjustMarginMs);
    const end = Math.min(Math.round(b.endAdjustMs), d.adjustMarginMs);

    const client = await d.pool.connect();
    try {
      await client.query("BEGIN");
      const p = (await client.query("SELECT doc, revision FROM projects WHERE id = $1 FOR UPDATE", [m.project_id])).rows[0];
      const doc = p.doc as { revision: number; assets: { durationMs?: number }[]; tracks: { clips: { type: string; inMs: number; outMs: number }[] }[] };
      const clip = doc.tracks[0]?.clips.find((c) => c.type === "media");
      if (!clip) throw new Error("Projeto sem clipe de vídeo");
      const original = (m.signals.originalClip as { inMs: number; outMs: number } | undefined) ?? { inMs: clip.inMs, outMs: clip.outMs };
      const maxMs = doc.assets[0]?.durationMs ?? original.outMs + d.adjustMarginMs;
      const nextOut = clamp(original.outMs + end, Math.min(1000, maxMs), maxMs);
      const nextIn = clamp(original.inMs + start, 0, Math.max(0, nextOut - 1000));
      // a camada da câmera é o mesmo trecho do mesmo vídeo
      for (const c of doc.tracks.flatMap((t) => t.clips)) {
        if (c === clip || (c as { id?: string }).id === `cam_${(clip as { id?: string }).id}`) Object.assign(c, { inMs: nextIn, outMs: nextOut });
      }
      const revision = p.revision + 1;
      doc.revision = revision;
      await client.query("UPDATE projects SET doc = $2, revision = $3, updated_at = now() WHERE id = $1", [m.project_id, JSON.stringify(doc), revision]);
      await client.query("UPDATE moments SET signals = signals || $2::jsonb WHERE id = $1", [
        momentId,
        JSON.stringify({ originalClip: original, adjust: { startAdjustMs: start, endAdjustMs: end } }),
      ]);
      await client.query(
        "UPDATE moment_feedback SET start_adjust_ms = $2, end_adjust_ms = $3 WHERE moment_id = $1 AND decision = 'approved'",
        [momentId, start, end],
      );
      await client.query("COMMIT");
      return json(200, { startAdjustMs: start, endAdjustMs: end, inMs: nextIn, outMs: nextOut, revision });
    } catch (err) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  });
}

/** Enquadramento salvo pela pessoa para o canal do corte. */
export async function channelFraming(db: Pick<Pool, "query">, userId: string, momentId: string): Promise<{ channel: string; framing: Framing | null }> {
  const r = (
    await db.query(
      `SELECT mo.channel_login, c.framing FROM moments m JOIN monitors mo ON mo.id = m.monitor_id
       LEFT JOIN channel_framing c ON c.user_id = $2 AND c.channel_login = mo.channel_login WHERE m.id = $1`,
      [momentId, userId],
    )
  ).rows[0];
  return { channel: r.channel_login, framing: parseFraming(r.framing) };
}

/**
 * Formato do corte (vertical ou horizontal) e enquadramento da facecam. Sem `framing`, só troca o formato com o
 * enquadramento deste corte (ou o do canal). Com `remember`, vale também para os pendentes do canal ainda não editados
 * e para os cortes novos.
 */
export function handleFraming(req: Request, momentId: string, d: MomentDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    const m = await loadOwned(d.pool, s.userId, momentId);
    if (!m) return NOT_FOUND();
    const b = await readJson(req);
    const aspect = b?.aspect;
    if (aspect !== "9:16" && aspect !== "16:9") return json(422, { error: "Escolha vertical (9:16) ou horizontal (16:9)." });
    const given = b?.framing === undefined ? undefined : parseFraming(b.framing);
    if (given === null) return json(422, { error: "O enquadramento está fora da tela." });
    if (!m.project_id || m.asset_deleted || m.state === "expired") return json(410, { error: "O arquivo desse corte não está mais disponível." });

    const client = await d.pool.connect();
    try {
      await client.query("BEGIN");
      const saved = await channelFraming(client, s.userId, momentId);
      const write = async (id: string, doc: Project, revision: number, framing: Framing | null, to: "9:16" | "16:9") => {
        const next = { ...applyFraming(doc, to, framing), revision: revision + 1 };
        await client.query("UPDATE projects SET doc = $2, revision = $3, updated_at = now() WHERE id = $1", [id, JSON.stringify(next), next.revision]);
        return next.revision;
      };
      const p = (await client.query("SELECT doc, revision FROM projects WHERE id = $1 FOR UPDATE", [m.project_id])).rows[0];
      const revision = await write(m.project_id, p.doc, p.revision, given ?? parseFraming(p.doc.ext?.framing) ?? saved.framing, aspect);
      if (given && b?.remember === true) {
        await client.query(
          `INSERT INTO channel_framing (user_id, channel_login, framing) VALUES ($1,$2,$3)
           ON CONFLICT (user_id, channel_login) DO UPDATE SET framing = EXCLUDED.framing, updated_at = now()`,
          [s.userId, saved.channel, JSON.stringify(given)],
        );
        const others = (
          await client.query(
            `SELECT p.id, p.doc, p.revision FROM projects p JOIN moments m ON m.id = p.moment_id JOIN monitors mo ON mo.id = m.monitor_id
             WHERE mo.user_id = $1 AND mo.channel_login = $2 AND m.id <> $3 AND m.state = 'pending' AND m.deleted_at IS NULL
               AND p.deleted_at IS NULL AND p.edited_at IS NULL
             ORDER BY p.id FOR UPDATE OF p`,
            [s.userId, saved.channel, momentId],
          )
        ).rows;
        for (const o of others) await write(o.id, o.doc, o.revision, given, o.doc.format?.aspect === "16:9" ? "16:9" : "9:16");
      }
      await client.query("COMMIT");
      return json(200, { revision });
    } catch (err) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  });
}

/**
 * Excluir de vez: some da lista, o projeto é apagado e o vídeo vai para a faxina.
 * A linha do corte fica (feedback de aprovação e limite por hora dependem dela). Repetir não faz mal.
 */
export function handleDeleteMoment(req: Request, momentId: string, d: MomentDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    if (!isUuid(momentId)) return NOT_FOUND();
    const own = (await d.pool.query("SELECT 1 FROM moments m JOIN monitors mo ON mo.id = m.monitor_id WHERE m.id = $1 AND mo.user_id = $2", [momentId, s.userId])).rows[0];
    if (!own) return NOT_FOUND();
    const client = await d.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("UPDATE moments SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL", [momentId]);
      for (const table of ["assets", "exports"]) {
        await client.query(`UPDATE ${table} SET expires_at = now() WHERE deleted_at IS NULL AND project_id IN (SELECT id FROM projects WHERE moment_id = $1)`, [momentId]);
      }
      await client.query("UPDATE projects SET deleted_at = now() WHERE moment_id = $1 AND deleted_at IS NULL", [momentId]);
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
    return json(200, { ok: true });
  });
}

/** Tudo que a tela de corte precisa além da lista: janela do clipe no arquivo, ajuste salvo e chat por segundo. */
export function handleMomentDetail(req: Request, momentId: string, d: MomentDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    const m = await loadOwned(d.pool, s.userId, momentId);
    if (!m) return NOT_FOUND();
    const row = (
      await d.pool.query(
        `SELECT m.monitor_id, floor(extract(epoch FROM m.start_ts)*1000)::bigint AS s, floor(extract(epoch FROM m.end_ts)*1000)::bigint AS e,
                (SELECT p.doc FROM projects p WHERE p.moment_id = m.id ORDER BY p.created_at LIMIT 1) AS doc
         FROM moments m WHERE m.id = $1`,
        [momentId],
      )
    ).rows[0];
    const startTs = Number(row.s);
    const endTs = Number(row.e);
    const margin = d.adjustMarginMs;
    const clip = (row.doc as { tracks?: { clips: { type: string; inMs: number; outMs: number }[] }[] } | null)?.tracks?.[0]?.clips.find((c) => c.type === "media");
    const original = (m.signals.originalClip as { inMs: number; outMs: number } | undefined) ?? (clip ? { inMs: clip.inMs, outMs: clip.outMs } : null);
    const adj = (m.signals.adjust ?? {}) as { startAdjustMs?: number; endAdjustMs?: number };

    // um ponto por segundo, da margem antes do corte até a margem depois; vale a mensagem/s da janela de chat que cobre o segundo
    const from = startTs - margin;
    const to = endTs + margin;
    const wins = (
      await d.pool.query(
        `SELECT floor(extract(epoch FROM window_start)*1000)::bigint AS t, window_ms, msgs FROM chat_windows
         WHERE monitor_id = $1 AND window_start >= to_timestamp(($2::bigint - 60000) / 1000.0) AND window_start < to_timestamp($3::bigint / 1000.0)`,
        [row.monitor_id, from, to],
      )
    ).rows.map((w) => ({ t: Number(w.t), ms: w.window_ms as number, perSec: (w.msgs as number) / ((w.window_ms as number) / 1000) }));
    const n = Math.ceil((to - from) / 1000);
    const chat = Array.from({ length: n }, (_, k) => {
      const t = from + k * 1000;
      return wins.find((w) => t >= w.t && t < w.t + w.ms)?.perSec ?? 0;
    });
    // volume (dB) de cada segundo do arquivo do corte, medido na hora de cortar; o gráfico abre `margin` antes do início do clipe.
    // Antes e depois do que foi medido vale o piso de -90 dB. Sem medição (cortes antigos), lista vazia.
    const volumeDb = Array.isArray(m.signals.volumeDb) ? (m.signals.volumeDb as number[]) : [];
    const firstSec = Math.round(((original?.inMs ?? margin) - margin) / 1000);
    const volume = volumeDb.length ? Array.from({ length: n }, (_, k) => volumeDb[firstSec + k] ?? -90) : [];
    // camadas do vídeo da live (ação e, se houver, câmera): o que a prévia desenha
    const doc = row.doc as Project | null;
    const live = doc?.assets ? mainAsset(doc) : undefined;
    const layers = (doc?.tracks ?? []).flatMap((t) => {
      const c = t.kind === "video" ? t.clips.find((x) => x.type === "media" && x.assetId === live?.id) : undefined;
      return c?.type === "media" ? [{ crop: c.transform?.crop ?? { x: 0, y: 0, w: 1, h: 1 }, ...(c.transform?.frame ? { frame: c.transform.frame } : {}) }] : [];
    });
    return json(200, {
      startTs,
      endTs,
      marginMs: margin,
      volume,
      aspect: doc?.format?.aspect ?? "9:16",
      output: doc?.format ? { width: doc.format.width, height: doc.format.height } : null,
      source: live?.width && live.height ? { width: live.width, height: live.height } : null,
      layers,
      framing: parseFraming(doc?.ext?.framing) ?? (await channelFraming(d.pool, s.userId, momentId)).framing,
      originalInMs: original?.inMs ?? null,
      originalOutMs: original?.outMs ?? null,
      assetDurationMs: (row.doc as { assets?: { durationMs?: number }[] } | null)?.assets?.[0]?.durationMs ?? null,
      adjust: { startAdjustMs: adj.startAdjustMs ?? 0, endAdjustMs: adj.endAdjustMs ?? 0 },
      chat: wins.length ? chat : [],
    });
  });
}

export function handleAssetUrl(req: Request, assetId: string, d: MomentDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    if (!isUuid(assetId)) return json(404, { error: "Arquivo não encontrado." });
    const a = (await d.pool.query("SELECT storage_key FROM assets WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL", [assetId, s.userId])).rows[0];
    if (!a) return json(404, { error: "Arquivo não encontrado." });
    return json(200, { url: await d.s3.signedGetUrl(a.storage_key, 600) });
  });
}
/** Miniatura JPEG do vídeo (só o dono). 404 se ainda não foi gerada: a tela usa o degradê no lugar. */
export function handleAssetThumb(req: Request, assetId: string, d: MomentDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    if (!isUuid(assetId)) return json(404, { error: "Miniatura não encontrada." });
    const a = (await d.pool.query("SELECT kind, storage_key FROM assets WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL", [assetId, s.userId])).rows[0];
    if (!a) return json(404, { error: "Miniatura não encontrada." });
    let body: Buffer;
    try {
      body = await d.s3.get(thumbKey(assetId));
    } catch {
      // sem miniatura do worker (arquivo enviado pela pessoa): gera agora e guarda para as próximas
      if (a.kind !== "video" && a.kind !== "image") return json(404, { error: "Miniatura não encontrada." });
      try {
        body = await makeThumb(await d.s3.get(a.storage_key), a.kind);
        await d.s3.put(thumbKey(assetId), body);
      } catch {
        return json(404, { error: "Miniatura não encontrada." });
      }
    }
    return new Response(new Uint8Array(body), { status: 200, headers: { "content-type": "image/jpeg", "content-length": String(body.length), "cache-control": "private, max-age=86400" } });
  });
}
/** Bytes do arquivo pelo próprio servidor (mesma origem: o editor não depende de CORS do S3). Só o dono. */
export function handleAssetFile(req: Request, assetId: string, d: MomentDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    if (!isUuid(assetId)) return json(404, { error: "Arquivo não encontrado." });
    const a = (await d.pool.query("SELECT storage_key FROM assets WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL", [assetId, s.userId])).rows[0];
    if (!a) return json(404, { error: "Arquivo não encontrado." });
    // ?proxy=1 (prévia do editor): a cópia leve, se existir; senão o original
    let body: Buffer | undefined;
    if (new URL(req.url).searchParams.get("proxy") === "1") body = await d.s3.get(proxyKey(assetId)).catch(() => undefined);
    body ??= await d.s3.get(a.storage_key);
    return new Response(new Uint8Array(body), { status: 200, headers: { "content-type": "video/mp4", "content-length": String(body.length), "cache-control": "private, max-age=300" } });
  });
}
