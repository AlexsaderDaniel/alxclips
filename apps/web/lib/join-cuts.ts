import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { planState, storageLeft } from "@alx/credits";
import { applyFraming, CAMERA_TRACK_ID, clipEndMs, mainAsset, parseFraming, validateProject, type MediaClip, type Project, type Track } from "@alx/project";
import { proxyKey, thumbKey } from "@alx/storage";
import { guard, isUuid, json, readJson } from "./http";
import { MAX_JOIN, MIN_JOIN } from "./join-options";
import { approve, channelFraming, type MomentDeps } from "./moments";
import { blankProject } from "./projects";
import { requireUser } from "./session";

/** Dias que as cópias de uma montagem duram (o mesmo prazo do corte aprovado). */
const KEEP_DAYS = 7;

/** O vídeo da live de um corte: a trilha da ação e a da câmera (textos, músicas e legendas ficam de fora). */
function liveTracks(doc: Project) {
  const asset = mainAsset(doc);
  const clipsOf = (t: Track | undefined) => (t?.clips ?? []).filter((c): c is MediaClip => c.type === "media" && c.assetId === asset?.id);
  const action = doc.tracks.find((t) => t.kind === "video" && t.id !== CAMERA_TRACK_ID && clipsOf(t).length > 0);
  return { asset, action: clipsOf(action), camera: clipsOf(doc.tracks.find((t) => t.id === CAMERA_TRACK_ID)), muted: !!action?.muted };
}

/** Os cortes um depois do outro: a ação numa trilha e as câmeras em outra, cada uma alinhada com o seu corte. */
export function joinDocs(base: Project, parts: { doc: Project; assetId: string; storageKey: string }[]): Project {
  const video: MediaClip[] = [];
  const camera: MediaClip[] = [];
  const assets: Project["assets"] = [];
  let at = 0;
  parts.forEach((part, i) => {
    const live = liveTracks(part.doc);
    const all = [...live.action, ...live.camera];
    const from = Math.min(...all.map((c) => c.startMs));
    const moved = (c: MediaClip, id: string): MediaClip => ({ ...c, id, assetId: part.assetId, startMs: at + c.startMs - from });
    video.push(...live.action.map((c, k) => ({ ...moved(c, `s${i + 1}_${k}`), ...(live.muted ? { volume: 0 } : {}) })));
    camera.push(...live.camera.map((c, k) => moved(c, `cam_s${i + 1}_${k}`)));
    assets.push({ ...live.asset!, id: part.assetId, storageKey: part.storageKey });
    at += Math.max(...all.map(clipEndMs)) - from;
  });
  const track = (id: string, name: string, muted: boolean, clips: MediaClip[]): Track => ({ id, kind: "video", name, muted, locked: false, clips });
  return {
    ...base,
    assets,
    tracks: [track("t_video", "Vídeo", false, video), ...(camera.length ? [track(CAMERA_TRACK_ID, "Câmera", true, camera)] : [])],
  };
}

type Part = {
  cut: { id: string; state: string; signals: Record<string, any>; asset_id: string; origin: string; bytes: number; duration_ms: number | null };
  assetId: string; storageKey: string;
};

const NO_SPACE = "Não há espaço no seu plano para as cópias desses cortes. Exclua cortes ou projetos e tente de novo.";

/** Grava a montagem e aprova os cortes numa transação só. Devolve false, sem gravar nada, se já não couber no plano. */
async function save(pool: Pool, userId: string, projectId: string, built: Project, parts: Part[]): Promise<boolean> {
  const doc = JSON.stringify(built);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // a conferência do espaço e o insert dos assets não podem se intercalar com outra montagem da mesma pessoa
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`storage:${userId}`]);
    if (parts.reduce((n, p) => n + p.cut.bytes, 0) > storageLeft((await planState(client, userId))!)) {
      await client.query("ROLLBACK");
      return false;
    }
    await client.query("INSERT INTO projects (id, user_id, title, schema_version, revision, doc) VALUES ($1,$2,$3,'1.0.0',1,$4)", [projectId, userId, `Montagem de ${parts.length} cortes`, doc]);
    for (const p of parts) {
      await client.query(
        `INSERT INTO assets (id, project_id, user_id, kind, origin, storage_key, size_bytes, duration_ms, expires_at)
         VALUES ($1,$2,$3,'video',$4,$5,$6,$7, now() + make_interval(days => $8))`,
        [p.assetId, projectId, userId, p.cut.origin, p.storageKey, p.cut.bytes, p.cut.duration_ms, KEEP_DAYS],
      );
      await approve(client, userId, p.cut);
    }
    await client.query("INSERT INTO project_versions (project_id, revision, schema_version, doc, created_by_kind) VALUES ($1,1,'1.0.0',$2,'user')", [projectId, doc]);
    await client.query("COMMIT");
    return true;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

/**
 * "Juntar no editor": um projeto novo com os cortes marcados, na ordem marcada. Os vídeos são copiados, então excluir ou
 * descartar um corte depois não estraga a montagem. Os pendentes passam a aprovados; os projetos dos cortes não mudam.
 */
export function handleJoinCuts(req: Request, d: MomentDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    const b = await readJson(req);
    const ids = b?.ids;
    const aspect = b?.aspect;
    if (!Array.isArray(ids) || ids.length < MIN_JOIN || ids.length > MAX_JOIN || !ids.every((x) => typeof x === "string" && isUuid(x)) || new Set(ids).size !== ids.length) {
      return json(422, { error: `Marque de ${MIN_JOIN} a ${MAX_JOIN} cortes.` });
    }
    if (aspect !== "9:16" && aspect !== "16:9") return json(422, { error: "Escolha vertical (9:16) ou horizontal (16:9)." });
    const plan = (await planState(d.pool, s.userId))!;
    if (plan.ended) return json(403, { error: "Seu plano terminou. Assine um plano para juntar cortes." });

    const rows = (
      await d.pool.query(
        `SELECT m.id, m.state, m.signals, p.doc, a.id AS asset_id, a.storage_key, a.origin, a.duration_ms, COALESCE(a.size_bytes, 0)::float8 AS bytes,
                (a.id IS NOT NULL AND a.deleted_at IS NULL AND (a.expires_at IS NULL OR a.expires_at > now()) AND p.deleted_at IS NULL) AS alive
         FROM moments m JOIN monitors mo ON mo.id = m.monitor_id
         LEFT JOIN projects p ON p.moment_id = m.id LEFT JOIN assets a ON a.project_id = p.id AND a.origin <> 'upload'
         WHERE m.id = ANY($1::uuid[]) AND mo.user_id = $2 AND m.deleted_at IS NULL`,
        [ids, s.userId],
      )
    ).rows;
    const cuts = (ids as string[]).map((id) => rows.find((r) => r.id === id));
    if (cuts.some((c) => !c)) return json(404, { error: "Corte não encontrado." });
    const usable = (c: (typeof rows)[number]) => c.alive && (c.state === "pending" || c.state === "approved") && liveTracks(c.doc).action.length > 0;
    if (!cuts.every((c) => usable(c!))) return json(410, { error: "Um dos cortes marcados não está mais disponível. Desmarque e tente de novo." });
    if (cuts.reduce((n, c) => n + c!.bytes, 0) > storageLeft(plan)) {
      return json(409, { error: NO_SPACE });
    }

    // o corte que já está no formato escolhido vai como está; no outro formato, é reenquadrado
    const docs: Project[] = [];
    for (const c of cuts) {
      const doc = c!.doc as Project;
      if (doc.format.aspect === aspect) docs.push(doc);
      else docs.push(applyFraming(doc, aspect, parseFraming(doc.ext?.framing) ?? (await channelFraming(d.pool, s.userId, c!.id)).framing));
    }

    const projectId = randomUUID();
    const parts = docs.map((doc, i) => {
      const assetId = randomUUID();
      return { doc, cut: cuts[i]!, assetId, storageKey: `cuts/${s.userId}/${assetId}.mp4` };
    });
    const built = joinDocs(blankProject(projectId, new Date(), aspect), parts);
    const valid = validateProject(built);
    if (!valid.ok) throw new Error(`montagem inválida: ${valid.errors[0]?.message}`);

    const written: string[] = [];
    const copy = async (from: string, to: string) => {
      const body = await d.s3.get(from);
      written.push(to);
      await d.s3.put(to, body);
    };
    const undo = () => Promise.all(written.map((key) => d.s3.remove(key).catch(() => undefined)));
    try {
      for (const p of parts) {
        await copy(p.cut.storage_key, p.storageKey);
        // a cópia leve e a miniatura podem não existir: o editor usa o original e a miniatura é refeita
        await copy(proxyKey(p.cut.asset_id), proxyKey(p.assetId)).catch(() => undefined);
        await copy(thumbKey(p.cut.asset_id), thumbKey(p.assetId)).catch(() => undefined);
      }
      // a conexão do banco só depois das cópias, que podem demorar
      if (!(await save(d.pool, s.userId, projectId, built, parts))) {
        await undo();
        return json(409, { error: NO_SPACE });
      }
    } catch (err) {
      await undo();
      throw err;
    }
    return json(201, { projectId });
  });
}
