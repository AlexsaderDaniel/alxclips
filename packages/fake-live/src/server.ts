import { spawn, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { WebSocket, WebSocketServer } from "ws";

export type ChatLine = { atSec: number; text: string; chatter: string };

export type FakeLiveOptions = {
  port?: number;
  /** Login do canal falso e o id dele na "Twitch". */
  channelLogin?: string;
  channelId?: string;
  /** Chat que será reproduzido assim que o worker assinar. Padrão: chat plano e um pico com risada. */
  chat?: ChatLine[];
  ffmpegPath?: string;
};

/** Chat plano (1 mensagem a cada 2,5 s) e, a partir de `spikeAtSec`, um pico de 14 mensagens por janela de 5 s com risada. */
export function defaultChat(spikeAtSec = 75, totalSec = 150): ChatLine[] {
  const out: ChatLine[] = [];
  for (let t = 0; t < totalSec; t += 2.5) {
    const spike = t >= spikeAtSec && t < spikeAtSec + 15;
    if (spike) {
      for (let j = 0; j < 7; j++) out.push({ atSec: t + j * 0.35, text: j % 2 === 0 ? "kkkkkkk" : "KEKW", chatter: `c${(Math.floor(t) + j) % 11}` });
    } else out.push({ atSec: t, text: "oi", chatter: `c${Math.floor(t) % 5}` });
  }
  return out;
}

/**
 * Imita o que o ALXclips usa da Twitch: OAuth, Helix (users, streams, videos, assinatura de EventSub),
 * EventSub por WebSocket (reproduz um roteiro de chat) e um vídeo ao vivo gerado pelo ffmpeg em /live.ts.
 */
export async function startFakeLive(o: FakeLiveOptions = {}) {
  const login = o.channelLogin ?? "canal_falso";
  const channelId = o.channelId ?? "9001";
  const chat = o.chat ?? defaultChat();
  let live = true;
  const sessions = new Map<string, WebSocket>();
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const ffmpegs = new Set<ChildProcess>();

  const json = (res: import("node:http").ServerResponse, status: number, body: unknown) => {
    res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
  };
  const readBody = (req: import("node:http").IncomingMessage) =>
    new Promise<string>((resolve) => {
      let b = "";
      req.on("data", (c) => (b += c));
      req.on("end", () => resolve(b));
    });

  const http = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    const p = url.pathname;
    if (p === "/oauth2/authorize") {
      const redirect = new URL(url.searchParams.get("redirect_uri") ?? "http://localhost/");
      redirect.searchParams.set("code", "codigo-falso");
      redirect.searchParams.set("state", url.searchParams.get("state") ?? "");
      res.writeHead(302, { location: redirect.toString() }).end();
    } else if (p === "/oauth2/token") {
      json(res, 200, { access_token: `tok-${randomUUID()}`, refresh_token: "refresh-falso", expires_in: 14400, scope: ["user:read:chat", "clips:edit", "channel:manage:clips"], token_type: "bearer" });
    } else if (p === "/helix/users") {
      const wanted = url.searchParams.get("login");
      if (!wanted) json(res, 200, { data: [{ id: "1000", login: "viewer_dev" }] });
      else if (wanted.toLowerCase() === login) json(res, 200, { data: [{ id: channelId, login }] });
      else json(res, 200, { data: [] });
    } else if (p === "/helix/streams") {
      const ids = url.searchParams.getAll("user_id");
      json(res, 200, { data: live && ids.includes(channelId) ? [{ id: "stream-1", user_id: channelId, started_at: new Date(Date.now() - 60_000).toISOString() }] : [] });
    } else if (p === "/helix/videos") {
      json(res, 200, { data: [] });
    } else if (p === "/helix/eventsub/subscriptions" && req.method === "POST") {
      const body = JSON.parse((await readBody(req)) || "{}") as { transport?: { session_id?: string } };
      const ws = sessions.get(body.transport?.session_id ?? "");
      if (!ws) return json(res, 400, { error: "sessão desconhecida" });
      json(res, 202, { data: [{ id: randomUUID(), status: "enabled" }] });
      play(ws);
    } else if (p === "/live.ts") {
      res.writeHead(200, { "content-type": "video/mp2t" });
      const ff = spawn(o.ffmpegPath ?? "ffmpeg", [
        "-v", "error", "-re",
        "-f", "lavfi", "-i", "testsrc2=size=1280x720:rate=30",
        "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000",
        "-c:v", "libx264", "-preset", "ultrafast", "-tune", "zerolatency", "-g", "30", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-f", "mpegts", "pipe:1",
      ], { stdio: ["ignore", "pipe", "ignore"] });
      ffmpegs.add(ff);
      ff.stdout.pipe(res);
      const stop = () => ff.kill("SIGKILL");
      res.on("close", stop);
      ff.on("exit", () => ffmpegs.delete(ff));
    } else {
      res.writeHead(404).end();
    }
  });

  const wss = new WebSocketServer({ server: http, path: "/ws" });
  wss.on("connection", (ws) => {
    const id = randomUUID();
    sessions.set(id, ws);
    const envelope = (type: string, payload: unknown, extra: Record<string, unknown> = {}) =>
      JSON.stringify({ metadata: { message_id: randomUUID(), message_type: type, message_timestamp: new Date().toISOString(), ...extra }, payload });
    ws.send(envelope("session_welcome", { session: { id, keepalive_timeout_seconds: 10 } }));
    const ka = setInterval(() => ws.readyState === ws.OPEN && ws.send(envelope("session_keepalive", {})), 5000);
    ws.on("close", () => {
      clearInterval(ka);
      sessions.delete(id);
    });
    (ws as WebSocket & { envelope?: typeof envelope }).envelope = envelope;
  });

  function play(ws: WebSocket) {
    const envelope = (ws as WebSocket & { envelope: (t: string, p: unknown, e?: Record<string, unknown>) => string }).envelope;
    for (const line of chat) {
      const t = setTimeout(() => {
        timers.delete(t);
        if (ws.readyState !== ws.OPEN) return;
        ws.send(
          envelope("notification", {
            subscription: { type: "channel.chat.message" },
            event: { chatter_user_id: line.chatter, message_id: randomUUID(), message: { text: line.text, fragments: [{ type: "text" }] } },
          }, { subscription_type: "channel.chat.message" }),
        );
      }, line.atSec * 1000);
      timers.add(t);
    }
  }

  await new Promise<void>((res) => http.listen(o.port ?? 0, res));
  const port = (http.address() as { port: number }).port;
  return {
    port,
    channelLogin: login,
    channelId,
    apiBase: `http://localhost:${port}/helix`,
    oauthBase: `http://localhost:${port}/oauth2`,
    wsUrl: `ws://localhost:${port}/ws`,
    streamUrl: `http://localhost:${port}/live.ts`,
    setLive: (v: boolean) => void (live = v),
    async close() {
      for (const t of timers) clearTimeout(t);
      for (const f of ffmpegs) f.kill("SIGKILL");
      for (const ws of sessions.values()) ws.terminate();
      wss.close();
      await new Promise<void>((res) => http.close(() => res()));
    },
  };
}
