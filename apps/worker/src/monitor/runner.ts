import { pathToFileURL } from "node:url";
import { Redis } from "ioredis";
import pg from "pg";
import { loadConnection, publishMoment } from "@alx/db";
import { createS3, s3ConfigFromEnv } from "@alx/storage";
import { connectChat, createHelix, makeUserTokenProvider } from "@alx/twitch";
import { BufferRecorder, type RecorderHandle } from "../capture/recorder";
import { cutOfficial } from "../capture/official-clip";
import { streamlinkPipeSource } from "../capture/source";
import { cutMoment } from "../cutter/cut";
import { ensureProfile, runWatch } from "../phase0/watch";
import { autoCutAllowed } from "./cut-limit";
import { makeAudioPipeline, makeManualClipPoller } from "./extra-detectors";
import { makeMomentHook } from "./moment-hook";

export type RunnerHooks = {
  /** Substitui o gancho padrão (corte + aviso em tempo real); usado em testes. */
  onMoment?: (pool: pg.Pool, monitor: { id: string; userId: string; channelId: string; channelLogin: string }, momentId: string) => Promise<void>;
};

function need(env: NodeJS.ProcessEnv, name: string): string {
  const v = env[name];
  if (!v) throw new Error(`Variável de ambiente ${name} não definida`);
  return v;
}

/** Corpo do processo filho: conecta a Fase 0 ao banco para UM monitor. Devolve o status final. */
export async function runMonitor(
  monitorId: string,
  env: NodeJS.ProcessEnv = process.env,
  hooks: RunnerHooks = {},
  signal?: AbortSignal,
): Promise<"stopped" | "error"> {
  const pool = new pg.Pool({ connectionString: env.DATABASE_URL ?? "postgres://postgres:dev@localhost:5433/alx", max: 3 });
  try {
    const m = (
      await pool.query(
        "SELECT id, user_id, channel_id, channel_login, capture_mode, detection_mode FROM monitors WHERE id = $1",
        [monitorId],
      )
    ).rows[0];
    if (!m) throw new Error(`Monitor ${monitorId} não existe`);

    const encKey = need(env, "TOKEN_ENC_KEY");
    const clientId = need(env, "TWITCH_CLIENT_ID");
    const clientSecret = need(env, "TWITCH_CLIENT_SECRET");
    const conn = await loadConnection(pool, m.user_id, encKey);
    if (!conn) throw new Error("O usuário não conectou a conta da Twitch");

    const getToken = makeUserTokenProvider({
      pool, userId: m.user_id, encKey, clientId, clientSecret, oauthBase: env.TWITCH_OAUTH_BASE || undefined,
    });
    const helix = createHelix({ clientId, getToken, baseUrl: env.TWITCH_API_BASE || undefined });

    const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
    const log = (l: string) => console.log(`[monitor ${monitorId.slice(0, 8)}] ${l}`);
    const adjustMarginMs = Number(env.ADJUST_MARGIN_MS ?? 5000);
    const s3 = createS3(s3ConfigFromEnv(env));
    await s3.ensureBucket();
    const redis = new Redis(env.REDIS_URL ?? "redis://localhost:6380");
    const mode = m.capture_mode as "buffer" | "official_clip" | "chat_only";
    const hook = makeMomentHook({
      pool, mode, adjustMarginMs, now: Date.now, sleep, log,
      publish: (u, v) => publishMoment(redis, u, v),
      cut: (momentId) =>
        mode === "official_clip"
          ? cutOfficial({ pool, s3, helixFor: () => helix, now: Date.now, sleep, pendingTtlH: Number(env.CUT_PENDING_TTL_H ?? 48) }, momentId)
          : cutMoment({ pool, s3, now: Date.now, adjustMarginMs, pendingTtlH: Number(env.CUT_PENDING_TTL_H ?? 48) }, momentId),
    });

    const notify = (momentId: string) =>
      (hooks.onMoment ?? hook.onMoment)(pool, { id: m.id, userId: m.user_id, channelId: m.channel_id, channelLogin: m.channel_login }, momentId);
    // a detecção pode ser trocada na tela com o monitor rodando: relida a cada 10 s e valendo na hora para os dois detectores.
    // O volume já é medido em todo segmento gravado, então o detector fica sempre aquecido e só "liga" ao ser escolhido.
    let detection = m.detection_mode as "chat" | "audio" | "both";
    const audio =
      mode === "buffer"
        ? makeAudioPipeline({ pool, monitorId, source: mode, profile: (await ensureProfile(pool, m.user_id, monitorId)).detector, onMoment: notify, allow: () => autoCutAllowed(pool, monitorId), enabled: () => detection !== "chat", log })
        : null;
    // "Cortar agora": o site grava o momento e este processo corta (só no modo B, que tem buffer)
    const pollManual = mode === "buffer" ? makeManualClipPoller({ pool, monitorId, onMoment: notify, log }) : null;
    const manualTimer = pollManual ? setInterval(() => void pollManual().catch((e) => log(`cortes manuais: ${(e as Error).message}`)), 3000) : null;
    manualTimer?.unref();

    // Modo B: grava o buffer em paralelo; se o ffmpeg cair, reinicia depois de 5 s.
    let recording = mode === "buffer";
    let recHandle: RecorderHandle | null = null;
    const recorder = new BufferRecorder({ pool, s3, source: env.CAPTURE_SOURCE_URL ? async () => ["-i", env.CAPTURE_SOURCE_URL as string] : streamlinkPipeSource(), ttlMin: Number(env.BUFFER_TTL_MIN ?? 15), now: Date.now, log, onSegment: audio ? (s) => audio.onSegment(s) : undefined });
    const recLoop = (async () => {
      while (recording) {
        try {
          recHandle = await recorder.start(monitorId, m.channel_login);
          await recHandle.finished;
        } catch (err) {
          log(`gravador: ${(err as Error).message}`);
        }
        if (recording) await sleep(5000);
      }
    })();

    let audioSens: number | null = null;
    const beat = setInterval(() => {
      pool.query("UPDATE monitors SET last_heartbeat_at = now() WHERE id = $1", [monitorId]).catch(() => undefined);
      // detecção escolhida na tela (volume só existe com o vídeo do buffer)
      pool
        .query("SELECT detection_mode FROM monitors WHERE id = $1", [monitorId])
        .then((r) => {
          const d = r.rows[0]?.detection_mode as typeof detection | undefined;
          if (d && d !== detection && (mode === "buffer" || d === "chat")) {
            detection = d;
            log(`detecção agora: ${d === "both" ? "chat e volume" : d === "audio" ? "volume" : "chat"}`);
          }
        })
        .catch(() => undefined);
      // sensibilidade do volume mudada na tela vale em até 10 s, sem reiniciar o monitor
      if (audio) {
        pool
          .query("SELECT COALESCE(m.sensitivity, p.sensitivity)::float AS s FROM monitors m JOIN cut_profiles p ON p.id = m.profile_id WHERE m.id = $1", [monitorId])
          .then((r) => {
            const s = r.rows[0]?.s;
            if (typeof s === "number" && s !== audioSens) {
              if (audioSens !== null) log(`sensibilidade do volume agora em ${Math.round(s * 100)}%`);
              audioSens = s;
              audio.setSensitivity(s);
            }
          })
          .catch(() => undefined);
      }
    }, 10_000);
    beat.unref();

    try {
      const summary = await runWatch({
        pool,
        userId: m.user_id,
        twitchUserId: conn.twitchUserId,
        clientId,
        getToken,
        channelLogin: m.channel_login,
        monitorId,
        source: m.capture_mode,
        detectChat: () => detection !== "audio",
        allowMoment: () => autoCutAllowed(pool, monitorId),
        signal,
        log,
        onMoment: notify,
        deps: {
          helix,
          connectChat: (o) =>
            connectChat({
              ...o,
              wsUrl: env.TWITCH_WS_URL || undefined,
              helixBase: env.TWITCH_API_BASE || undefined,
            }),
          now: Date.now,
          sleep,
        },
      });
      return summary.status === "error" ? "error" : "stopped";
    } finally {
      clearInterval(beat);
      recording = false;
      await (recHandle as RecorderHandle | null)?.stop().catch(() => undefined);
      await recLoop;
      if (manualTimer) clearInterval(manualTimer);
      await audio?.flush();
      await hook.drain();
      redis.disconnect();
    }
  } finally {
    await pool.end();
  }
}

// Ponto de entrada quando o supervisor faz fork deste arquivo.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const monitorId = process.argv[2];
  if (!monitorId) {
    console.error("uso: runner.ts <monitorId>");
    process.exit(2);
  }
  const ac = new AbortController();
  process.on("SIGTERM", () => ac.abort());
  runMonitor(monitorId, process.env, {}, ac.signal).then(
    (s) => process.exit(s === "stopped" ? 0 : 1),
    (err) => {
      console.error(`[monitor ${monitorId}]`, err instanceof Error ? err.message : err);
      process.exit(1);
    },
  );
}