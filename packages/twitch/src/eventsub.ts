import WebSocket from "ws";

export type ChatMessage = { ts: number; messageId: string; chatterId: string; text: string; emoteCount: number };
export type ChatStatus = "connecting" | "subscribed" | "reconnecting" | "closed";

const DEFAULT_WS_URL = "wss://eventsub.wss.twitch.tv/ws";
const DEFAULT_HELIX = "https://api.twitch.tv/helix";
const SEEN_MAX = 1000;

type Envelope = {
  metadata: { message_id: string; message_type: string; message_timestamp: string; subscription_type?: string };
  payload: {
    session?: { id: string; keepalive_timeout_seconds?: number; reconnect_url?: string };
    subscription?: { type?: string };
    event?: {
      chatter_user_id?: string;
      message_id?: string;
      message?: { text?: string; fragments?: { type: string }[] };
    };
  };
};

/**
 * Lê o chat de um canal por EventSub (WebSocket) com o token do usuário. Regras da documentação
 * (docs/verificacoes-twitch.md): assinar em até 10 s após o welcome; `session_reconnect` mantém as assinaturas;
 * sem mensagem por keepalive_timeout_seconds, reconectar do zero e reassinar. O texto das mensagens nunca é registrado.
 */
export function connectChat(o: {
  broadcasterId: string;
  userId: string;
  clientId: string;
  getToken: () => Promise<string>;
  wsUrl?: string;
  helixBase?: string;
  fetchFn?: typeof fetch;
  reconnectBaseMs?: number;
  keepaliveGraceMs?: number;
  onMessage: (m: ChatMessage) => void;
  onStatus: (s: ChatStatus, info?: string) => void;
}): { close(): void } {
  const wsUrl = o.wsUrl ?? DEFAULT_WS_URL;
  const helixBase = o.helixBase ?? DEFAULT_HELIX;
  const fetchFn = o.fetchFn ?? fetch;
  const base = o.reconnectBaseMs ?? 1000;
  const grace = o.keepaliveGraceMs ?? 5000;

  let stopped = false;
  let closedEmitted = false;
  let current: WebSocket | null = null;
  let retry = 0;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  const sockets = new Set<WebSocket>();
  const seen = new Set<string>();
  const order: string[] = [];

  const remember = (id: string): boolean => {
    if (seen.has(id)) return false;
    seen.add(id);
    order.push(id);
    if (order.length > SEEN_MAX) seen.delete(order.shift() as string);
    return true;
  };

  const stop = (info?: string) => {
    stopped = true;
    clearTimeout(retryTimer);
    for (const s of sockets) s.close();
    if (!closedEmitted) {
      closedEmitted = true;
      o.onStatus("closed", info);
    }
  };

  async function subscribe(sessionId: string): Promise<string | null> {
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await fetchFn(`${helixBase}/eventsub/subscriptions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${await o.getToken()}`, "Client-Id": o.clientId, "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "channel.chat.message",
          version: "1",
          condition: { broadcaster_user_id: o.broadcasterId, user_id: o.userId },
          transport: { method: "websocket", session_id: sessionId },
        }),
      });
      if (res.status === 401 && attempt === 0) continue; // getToken() pode renovar o token
      return res.ok ? null : `assinatura falhou (HTTP ${res.status})`;
    }
    return "assinatura falhou (HTTP 401)";
  }

  function connect(url: string, following: boolean): void {
    const ws = new WebSocket(url);
    sockets.add(ws);
    if (!following) current = ws;
    let keepaliveMs = 10_000 + grace;
    let keepaliveTimer: ReturnType<typeof setTimeout> | undefined;
    const arm = () => {
      clearTimeout(keepaliveTimer);
      keepaliveTimer = setTimeout(() => ws.terminate(), keepaliveMs);
    };
    arm();

    async function handle(raw: WebSocket.RawData): Promise<void> {
      let msg: Envelope;
      try {
        msg = JSON.parse(raw.toString()) as Envelope;
      } catch {
        return;
      }
      if (stopped) return;
      arm();
      const { metadata, payload } = msg;
      switch (metadata.message_type) {
        case "session_welcome": {
          const session = payload.session;
          if (!session) return;
          keepaliveMs = (session.keepalive_timeout_seconds ?? 10) * 1000 + grace;
          arm();
          if (following) {
            const old = current;
            current = ws;
            retry = 0;
            old?.close();
            return;
          }
          const err = await subscribe(session.id);
          if (stopped) return;
          if (err) stop(err);
          else {
            retry = 0;
            o.onStatus("subscribed");
          }
          return;
        }
        case "session_reconnect": {
          const next = payload.session?.reconnect_url;
          if (next) connect(next, true);
          return;
        }
        case "notification": {
          const type = metadata.subscription_type ?? payload.subscription?.type;
          const e = payload.event;
          if (type !== "channel.chat.message" || !e || !remember(metadata.message_id)) return;
          const ts = Date.parse(metadata.message_timestamp);
          o.onMessage({
            ts: Number.isNaN(ts) ? Date.now() : ts,
            messageId: e.message_id ?? metadata.message_id,
            chatterId: e.chatter_user_id ?? "",
            text: e.message?.text ?? "",
            emoteCount: (e.message?.fragments ?? []).filter((f) => f.type === "emote").length,
          });
          return;
        }
        case "revocation":
          stop("assinatura revogada pela Twitch");
          return;
        default:
          return; // session_keepalive: só renova o prazo (arm acima)
      }
    }

    ws.on("message", (raw) => void handle(raw));
    ws.on("error", () => undefined); // o evento 'close' sempre vem depois
    ws.on("close", () => {
      clearTimeout(keepaliveTimer);
      sockets.delete(ws);
      if (stopped || current !== ws) return;
      o.onStatus("reconnecting");
      const delay = Math.min(base * 2 ** retry, 30_000);
      retry++;
      retryTimer = setTimeout(() => {
        if (stopped) return;
        o.onStatus("connecting");
        connect(wsUrl, false);
      }, delay);
    });
  }

  o.onStatus("connecting");
  connect(wsUrl, false);
  return { close: () => stop() };
}
