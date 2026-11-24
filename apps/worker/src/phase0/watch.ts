import type { Pool } from "pg";
import {
  ChatAggregator,
  MomentDetector,
  scoreWindow,
  type ChatWindow,
  type DetectedMoment,
  type DetectorProfile,
} from "@alx/scoring";
import type { ChatMessage, ChatStatus, HelixCore } from "@alx/twitch";

const WINDOW_MS = 5000;
const POLL_STREAM_MS = 60_000;
const HISTORY_MAX = 120; // scoreWindow só olha as últimas 60

export type WatchSummary =
  | { status: "offline"; windows: 0; moments: 0; monitorId?: undefined; error?: undefined }
  | { status: "stopped" | "error"; monitorId: string; windows: number; moments: number; error?: string };

export type WatchOptions = {
  pool: Pool;
  userId: string; // users.id
  twitchUserId: string; // dono do token que lê o chat
  clientId: string;
  getToken: () => Promise<string>;
  channelLogin: string;
  profile?: Partial<DetectorProfile>;
  deps: {
    helix: HelixCore;
    connectChat: (o: {
      broadcasterId: string;
      userId: string;
      clientId: string;
      getToken: () => Promise<string>;
      onMessage: (m: ChatMessage) => void;
      onStatus: (s: ChatStatus, info?: string) => void;
    }) => { close(): void };
    now: () => number;
    sleep: (ms: number) => Promise<void>;
  };
  log?: (line: string) => void;
  /** Ctrl+C: encerra o laço de forma limpa (grava o que há e fecha o monitor como 'stopped'). */
  signal?: AbortSignal;
  /** Fase 1: usa um monitor que o supervisor já criou. O status final fica a cargo de quem chamou. */
  monitorId?: string;
  /** false: grava as janelas do chat mas não detecta momentos por chat (monitor só por volume). Padrão true. */
  /** false (ou função que devolve false) = grava as janelas mas não cria momentos por chat. Função é relida a cada janela, para trocar com o monitor rodando. */
  detectChat?: boolean | (() => boolean);
  /** Antes de gravar cada momento por chat: false = limite de cortes por hora do plano atingido (o momento é descartado). */
  allowMoment?: () => Promise<boolean>;
  /** Origem gravada nos momentos (padrão 'chat_only', como na Fase 0). */
  source?: "chat_only" | "buffer" | "official_clip";
  /** Chamado depois de cada momento gravado (o id é o de moments.id). */
  onMoment?: (momentId: string, m: DetectedMoment) => Promise<void>;
};

export async function ensureProfile(pool: Pool, userId: string, monitorId?: string): Promise<{ id: string; detector: DetectorProfile }> {
  let row = monitorId
    ? (await pool.query("SELECT p.*, COALESCE(m.sensitivity, p.sensitivity) AS effective_sensitivity FROM cut_profiles p JOIN monitors m ON m.profile_id = p.id WHERE m.id = $1", [monitorId])).rows[0]
    : (await pool.query("SELECT * FROM cut_profiles WHERE user_id = $1 AND is_default", [userId])).rows[0];
  if (!row) {
    row = (await pool.query("INSERT INTO cut_profiles (user_id, name, is_default) VALUES ($1, 'padrão', true) RETURNING *", [userId])).rows[0];
  }
  return {
    id: row.id,
    detector: {
      sensitivity: Number(row.effective_sensitivity ?? row.sensitivity),
      minDurationMs: row.min_duration_ms,
      maxDurationMs: row.max_duration_ms,
      padBeforeMs: row.pad_before_ms,
      padAfterMs: row.pad_after_ms,
      minGapMs: row.min_gap_ms,
    },
  };
}

/** Observa o chat de uma live ao vivo, grava janelas agregadas e momentos (sem vídeo e sem texto de mensagem). */
export async function runWatch(o: WatchOptions): Promise<WatchSummary> {
  const { pool, deps } = o;
  const log = o.log ?? (() => undefined);

  const channel = await deps.helix.getUserByLogin(o.channelLogin);
  if (!channel) throw new Error(`Canal "${o.channelLogin}" não encontrado na Twitch`);
  const source = o.source ?? "chat_only";
  const stream = await deps.helix.getStream(channel.id);
  if (!stream && !o.monitorId) return { status: "offline", windows: 0, moments: 0 };

  const prof = await ensureProfile(pool, o.userId, o.monitorId);
  const profile: DetectorProfile = { ...prof.detector, ...o.profile };

  let monitorId: string;
  if (o.monitorId) {
    monitorId = o.monitorId;
    if (stream) await pool.query("UPDATE monitors SET stream_id = $2 WHERE id = $1", [monitorId, stream.id]);
  } else {
    // sobra de uma execução anterior interrompida não pode impedir um novo monitor do mesmo canal
    await pool.query(
      `UPDATE monitors SET status = 'stopped', stopped_at = to_timestamp($3::double precision / 1000)
       WHERE user_id = $1 AND channel_id = $2 AND status IN ('pending','waiting_live','running','paused')`,
      [o.userId, channel.id, deps.now()],
    );
    monitorId = (
      await pool.query(
        `INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status, stream_id, started_at)
         VALUES ($1, $2, $3, 'chat_only', $4, 'running', $5, to_timestamp($6::double precision / 1000)) RETURNING id`,
        [o.userId, channel.id, channel.login, prof.id, (stream as { id: string }).id, deps.now()],
      )
    ).rows[0].id;
  }

  const chatOn = () => (typeof o.detectChat === "function" ? o.detectChat() : o.detectChat !== false);
  const aggregator = new ChatAggregator(WINDOW_MS);
  const detector = new MomentDetector(profile);
  const history: ChatWindow[] = [];
  const queue: ChatWindow[] = [];
  let windows = 0;
  let moments = 0;
  let chatError: string | undefined;
  let finishing = false;

  const insertMoment = async (m: DetectedMoment) => {
    if (o.allowMoment && !(await o.allowMoment())) {
      log("momento descartado: limite de cortes por hora do plano");
      return;
    }
    const ins = await pool.query(
      `INSERT INTO moments (monitor_id, start_ts, end_ts, peak_ts, score, reason, signals, source)
       VALUES ($1, to_timestamp($2::double precision / 1000), to_timestamp($3::double precision / 1000),
               to_timestamp($4::double precision / 1000), $5, $6, $7, $8) RETURNING id`,
      [monitorId, m.startTs, m.endTs, m.peakTs, m.score, m.reason, JSON.stringify(m.signals), source],
    );
    moments++;
    if (o.onMoment) await o.onMoment(ins.rows[0].id as string, m);
    log(`momento: pontuação ${m.score.toFixed(2)} (${m.reason})`);
  };

  const processQueue = async () => {
    while (queue.length) {
      const w = queue.shift() as ChatWindow;
      const scored = scoreWindow(history, w);
      await pool.query(
        `INSERT INTO chat_windows (monitor_id, window_start, window_ms, msgs, unique_chatters, emote_msgs, laugh_msgs, score)
         VALUES ($1, to_timestamp($2::double precision / 1000), $3, $4, $5, $6, $7, $8)
         ON CONFLICT (monitor_id, window_start) DO NOTHING`,
        [monitorId, w.windowStart, w.windowMs, w.msgs, w.uniqueChatters, w.emoteMsgs, w.laughMsgs, scored.score],
      );
      windows++;
      history.push(w);
      if (history.length > HISTORY_MAX) history.shift();
      // o detector sempre recebe as janelas (fica aquecido); só a gravação do momento depende da detecção escolhida
      for (const m of detector.push(w, scored)) if (chatOn()) await insertMoment(m);
    }
  };

  const chat = deps.connectChat({
    broadcasterId: channel.id,
    userId: o.twitchUserId,
    clientId: o.clientId,
    getToken: o.getToken,
    onMessage: (m) => {
      queue.push(...aggregator.push({ ts: m.ts, chatterId: m.chatterId, text: m.text, emoteCount: m.emoteCount }));
    },
    onStatus: (s, info) => {
      if (s === "closed" && !finishing) chatError = info ?? "chat encerrado";
    },
  });

  let liveSensitivity = profile.sensitivity;
  let lastPoll = deps.now();
  let offlineStreak = 0;
  while (true) {
    await deps.sleep(WINDOW_MS);
    queue.push(...aggregator.flush(deps.now()));
    await processQueue();
    if (chatError || o.signal?.aborted) break;
    // a sensibilidade pode ser mudada na tela com o monitor rodando: relê a cada janela (consulta leve)
    if (o.monitorId) {
      try {
        const cur = (await pool.query("SELECT COALESCE(m.sensitivity, p.sensitivity)::float AS s FROM monitors m JOIN cut_profiles p ON p.id = m.profile_id WHERE m.id = $1", [monitorId])).rows[0]?.s;
        if (typeof cur === "number" && cur !== liveSensitivity) {
          liveSensitivity = cur;
          detector.setSensitivity(cur);
          log(`sensibilidade do chat agora em ${Math.round(cur * 100)}%`);
        }
      } catch {
        /* mantém a atual */
      }
    }
    if (deps.now() - lastPoll >= POLL_STREAM_MS) {
      lastPoll = deps.now();
      try {
        offlineStreak = (await deps.helix.getStream(channel.id)) ? 0 : offlineStreak + 1;
      } catch (err) {
        log(`falha ao consultar a live (ignorada): ${(err as Error).message}`);
      }
      if (offlineStreak >= 2) break;
    }
  }

  finishing = true;
  queue.push(...aggregator.flush(deps.now()), ...aggregator.drain());
  await processQueue();
  for (const m of detector.flush()) if (chatOn()) await insertMoment(m);
  chat.close();
  if (!o.monitorId) {
    await pool.query(
      `UPDATE monitors SET status = $2, stopped_at = to_timestamp($3::double precision / 1000), error_message = $4 WHERE id = $1`,
      [monitorId, chatError ? "error" : "stopped", deps.now(), chatError ?? null],
    );
  }
  return chatError
    ? { status: "error", monitorId, windows, moments, error: chatError }
    : { status: "stopped", monitorId, windows, moments };
}
