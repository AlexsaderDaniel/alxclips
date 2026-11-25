import type { Pool } from "pg";
import { checkMonitorStart } from "@alx/credits";
import { parseChannelLink, type HelixCore } from "@alx/twitch";

export type StartDeps = { pool: Pool; helix: HelixCore; captureModeBEnabled: boolean };
export type StartError = "link_invalido" | "canal_inexistente" | "limite" | "modo_b_desativado" | "modo_a_indisponivel" | "limite_de_custo";
export type StartResult =
  | { monitorId: string; status: "waiting_live" | "pending" }
  | { error: StartError; detail?: string };

async function defaultProfileId(pool: Pool, userId: string): Promise<string> {
  const found = await pool.query("SELECT id FROM cut_profiles WHERE user_id = $1 AND is_default", [userId]);
  if (found.rows[0]) return found.rows[0].id;
  const made = await pool.query(
    "INSERT INTO cut_profiles (user_id, name, is_default) VALUES ($1, 'padrão', true) ON CONFLICT DO NOTHING RETURNING id",
    [userId],
  );
  if (made.rows[0]) return made.rows[0].id;
  return (await pool.query("SELECT id FROM cut_profiles WHERE user_id = $1 AND is_default", [userId])).rows[0].id;
}

/** Cria um monitor a partir de um link de canal, aplicando validação, modo de captura e limites. */
export async function startMonitor(
  deps: StartDeps,
  userId: string,
  input: string,
  opts: { profileId?: string; profile?: ProfileSpec; mode?: "buffer" | "official_clip"; detection?: "chat" | "audio" | "both"; sensitivity?: number | null } = {},
): Promise<StartResult> {
  const { pool, helix } = deps;
  const login = parseChannelLink(input);
  if (!login) return { error: "link_invalido" };

  const mode = opts.mode ?? "buffer";
  if (mode === "buffer" && !deps.captureModeBEnabled) return { error: "modo_b_desativado" };

  const channel = await helix.getUserByLogin(login);
  if (!channel) return { error: "canal_inexistente" };

  if (mode === "official_clip") {
    const c = (await pool.query("SELECT own_channel_id, can_download_clips FROM twitch_connections WHERE user_id = $1", [userId])).rows[0];
    if (!c || c.own_channel_id !== channel.id || !c.can_download_clips) return { error: "modo_a_indisponivel" };
  }

  const check = await checkMonitorStart(pool, userId);
  if (!check.ok) return check.reason === "paused" ? { error: "limite_de_custo" } : { error: "limite", detail: check.reason };

  // detecção por volume precisa do vídeo do buffer; no modo A só existe o chat
  const detection = mode === "buffer" ? (opts.detection ?? "chat") : "chat";
  const stream = await helix.getStream(channel.id);
  const status = stream ? "pending" : "waiting_live";
  // estilo de corte: perfil só deste monitor (não é o padrão do usuário); sai de volta se o monitor não for criado
  const own = !opts.profileId && opts.profile ? await createOwnProfile(pool, userId, channel.login, opts.profile) : null;
  const profileId = opts.profileId ?? own ?? (await defaultProfileId(pool, userId));
  try {
    const r = await pool.query(
      `INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status, detection_mode, sensitivity, avatar_url)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
      [userId, channel.id, channel.login, mode, profileId, status, detection, opts.sensitivity ?? null, (channel as { profileImageUrl?: string }).profileImageUrl ?? null],
    );
    return { monitorId: r.rows[0].id, status };
  } catch (err) {
    if (own) await pool.query("DELETE FROM cut_profiles WHERE id = $1", [own]).catch(() => undefined);
    if ((err as { code?: string }).code === "23505") return { error: "limite", detail: "ja_monitorando" };
    throw err;
  }
}

export type ProfileSpec = { minDurationMs: number; maxDurationMs: number; padBeforeMs: number; padAfterMs: number; minGapMs: number; aspect: "9:16" | "16:9" };

async function createOwnProfile(pool: Pool, userId: string, channel: string, p: ProfileSpec): Promise<string> {
  return (
    await pool.query(
      `INSERT INTO cut_profiles (user_id, name, min_duration_ms, max_duration_ms, pad_before_ms, pad_after_ms, min_gap_ms, aspect, is_default)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,false) RETURNING id`,
      [userId, `@${channel}`, p.minDurationMs, p.maxDurationMs, p.padBeforeMs, p.padAfterMs, p.minGapMs, p.aspect],
    )
  ).rows[0].id;
}
