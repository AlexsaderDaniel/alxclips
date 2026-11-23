import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { WebSocketServer, type WebSocket as WS } from "ws";
import { connectChat, type ChatMessage } from "../src/eventsub";

type Msg = { metadata: Record<string, string>; payload: unknown };
const meta = (type: string, extra: Record<string, string> = {}) => ({
  message_id: `m-${Math.random().toString(36).slice(2)}`,
  message_type: type,
  message_timestamp: "2026-11-23T20:00:00.000Z",
  ...extra,
});
const welcome = (id = "S1", keepalive = 10): Msg => ({
  metadata: meta("session_welcome"),
  payload: { session: { id, status: "connected", keepalive_timeout_seconds: keepalive } },
});
const chat = (messageId: string, text = "kkkkk", emotes = 0): Msg => ({
  metadata: { ...meta("notification", { subscription_type: "channel.chat.message" }), message_id: messageId, message_timestamp: "2026-11-23T20:00:05.000Z" },
  payload: {
    subscription: { type: "channel.chat.message" },
    event: {
      chatter_user_id: "u7",
      message_id: messageId,
      message: { text, fragments: [{ type: "text", text }, ...Array.from({ length: emotes }, () => ({ type: "emote", text: "Kappa" }))] },
    },
  },
});

async function waitFor(cond: () => boolean, ms = 3000): Promise<void> {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error("waitFor: tempo esgotado");
    await new Promise((r) => setTimeout(r, 10));
  }
}

let server: WebSocketServer;
let url: string;
let conns: { ws: WS; reqUrl: string }[];
let posts: { url: string; headers: Record<string, string>; body: unknown }[];
let subResponses: number[]; // status HTTP programados para as próximas assinaturas

beforeEach(async () => {
  conns = [];
  posts = [];
  subResponses = [];
  server = new WebSocketServer({ port: 0 });
  await new Promise<void>((r) => server.once("listening", () => r()));
  url = `ws://127.0.0.1:${(server.address() as { port: number }).port}/ws`;
  server.on("connection", (ws, req) => conns.push({ ws, reqUrl: req.url ?? "" }));
});
afterEach(async () => {
  for (const c of server.clients) c.terminate();
  await new Promise<void>((r) => server.close(() => r()));
});

const fetchFn = (async (u: string, init: RequestInit) => {
  posts.push({ url: u, headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) });
  return new Response("{}", { status: subResponses.shift() ?? 202 });
}) as unknown as typeof fetch;

function start(extra: Partial<Parameters<typeof connectChat>[0]> = {}) {
  const messages: ChatMessage[] = [];
  const statuses: string[] = [];
  let tokens = 0;
  const client = connectChat({
    broadcasterId: "B1",
    userId: "U1",
    clientId: "cid",
    getToken: async () => `tok${++tokens}`,
    wsUrl: url,
    helixBase: "http://helix.test/helix",
    fetchFn,
    reconnectBaseMs: 20,
    keepaliveGraceMs: 100,
    onMessage: (m) => messages.push(m),
    onStatus: (s, info) => statuses.push(info ? `${s}:${info}` : s),
    ...extra,
  });
  return { client, messages, statuses, tokensRequested: () => tokens };
}
const send = (i: number, m: Msg) => conns[i]?.ws.send(JSON.stringify(m));

describe("connectChat", () => {
  it("assina channel.chat.message com o token do usuário depois do welcome", async () => {
    const { client, statuses } = start();
    await waitFor(() => conns.length === 1);
    send(0, welcome("S1"));
    await waitFor(() => statuses.includes("subscribed"));
    expect(posts).toHaveLength(1);
    expect(posts[0]?.url).toBe("http://helix.test/helix/eventsub/subscriptions");
    expect(posts[0]?.headers).toMatchObject({ Authorization: "Bearer tok1", "Client-Id": "cid", "Content-Type": "application/json" });
    expect(posts[0]?.body).toEqual({
      type: "channel.chat.message",
      version: "1",
      condition: { broadcaster_user_id: "B1", user_id: "U1" },
      transport: { method: "websocket", session_id: "S1" },
    });
    expect(statuses[0]).toBe("connecting");
    client.close();
  });

  it("converte a notificação em ChatMessage", async () => {
    const { client, messages, statuses } = start();
    await waitFor(() => conns.length === 1);
    send(0, welcome());
    await waitFor(() => statuses.includes("subscribed"));
    send(0, chat("mid-1", "olha isso kkk", 2));
    await waitFor(() => messages.length === 1);
    expect(messages[0]).toEqual({
      ts: Date.parse("2026-11-23T20:00:05.000Z"),
      messageId: "mid-1",
      chatterId: "u7",
      text: "olha isso kkk",
      emoteCount: 2,
    });
    client.close();
  });

  it("a mesma message_id duas vezes entrega uma vez só", async () => {
    const { client, messages, statuses } = start();
    await waitFor(() => conns.length === 1);
    send(0, welcome());
    await waitFor(() => statuses.includes("subscribed"));
    send(0, chat("dup"));
    send(0, chat("dup"));
    send(0, chat("outra"));
    await waitFor(() => messages.length === 2);
    await new Promise((r) => setTimeout(r, 50));
    expect(messages.map((m) => m.messageId)).toEqual(["dup", "outra"]);
    client.close();
  });

  it("session_reconnect segue a nova URL sem reassinar e fecha a conexão antiga", async () => {
    const { client, messages, statuses } = start();
    await waitFor(() => conns.length === 1);
    send(0, welcome("S1"));
    await waitFor(() => statuses.includes("subscribed"));
    send(0, { metadata: meta("session_reconnect"), payload: { session: { id: "S1", reconnect_url: `${url}?reconnect=1` } } });
    await waitFor(() => conns.length === 2);
    expect(conns[1]?.reqUrl).toContain("reconnect=1");
    send(1, welcome("S1"));
    await waitFor(() => conns[0]?.ws.readyState === 3 /* CLOSED */);
    send(1, chat("depois-do-reconnect"));
    await waitFor(() => messages.length === 1);
    expect(posts).toHaveLength(1); // não reassinou
    client.close();
  });

  it("sem nenhuma mensagem pelo prazo do keepalive reconecta do zero e reassina", async () => {
    const { client, statuses } = start();
    await waitFor(() => conns.length === 1);
    send(0, welcome("S1", 1)); // keepalive de 1 s + 100 ms de tolerância
    await waitFor(() => statuses.includes("subscribed"));
    await waitFor(() => conns.length === 2, 4000);
    expect(statuses).toContain("reconnecting");
    send(1, welcome("S2", 10));
    await waitFor(() => posts.length === 2);
    expect((posts[1]?.body as { transport: { session_id: string } }).transport.session_id).toBe("S2");
    client.close();
  });

  it("assinatura com 401 pede o token de novo e tenta uma vez mais", async () => {
    subResponses.push(401, 202);
    const { client, statuses, tokensRequested } = start();
    await waitFor(() => conns.length === 1);
    send(0, welcome());
    await waitFor(() => statuses.includes("subscribed"));
    expect(tokensRequested()).toBe(2);
    expect(posts.map((p) => p.headers.Authorization)).toEqual(["Bearer tok1", "Bearer tok2"]);
    client.close();
  });

  it("assinatura recusada com 403 encerra sem ficar reconectando", async () => {
    subResponses.push(403);
    const { client, statuses } = start();
    await waitFor(() => conns.length === 1);
    send(0, welcome());
    await waitFor(() => statuses.some((s) => s.startsWith("closed")));
    expect(statuses.find((s) => s.startsWith("closed"))).toContain("403");
    await new Promise((r) => setTimeout(r, 150));
    expect(conns).toHaveLength(1);
    client.close();
  });

  it("close() fecha o socket e não reconecta", async () => {
    const { client, statuses } = start();
    await waitFor(() => conns.length === 1);
    send(0, welcome());
    await waitFor(() => statuses.includes("subscribed"));
    client.close();
    await waitFor(() => conns[0]?.ws.readyState === 3);
    await new Promise((r) => setTimeout(r, 150));
    expect(conns).toHaveLength(1);
    expect(statuses[statuses.length - 1]).toBe("closed");
  });

  it("queda da conexão pelo servidor reconecta com espera crescente", async () => {
    const { client } = start();
    await waitFor(() => conns.length === 1);
    conns[0]?.ws.close(4000);
    await waitFor(() => conns.length === 2, 2000);
    conns[1]?.ws.close(4000);
    await waitFor(() => conns.length === 3, 2000);
    client.close();
  });
});
