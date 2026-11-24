import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createHelix, connectChat, type ChatMessage } from "@alx/twitch";
import { startFakeLive } from "../src/server";

let fake: Awaited<ReturnType<typeof startFakeLive>>;
beforeAll(async () => {
  fake = await startFakeLive({ chat: [{ atSec: 0.1, text: "oi", chatter: "a" }, { atSec: 0.3, text: "kkkk", chatter: "b" }] });
});
afterAll(async () => {
  await fake.close();
});

describe("Twitch falsa", () => {
  it("Helix: usuário por login, o próprio usuário, stream ao vivo e canal inexistente", async () => {
    const helix = createHelix({ clientId: "c", getToken: async () => "t", baseUrl: fake.apiBase });
    expect(await helix.getUserByLogin("Canal_Falso")).toEqual({ id: "9001", login: "canal_falso" });
    expect(await helix.getUserByLogin("outro")).toBeNull();
    expect((await helix.getSelf()).login).toBe("viewer_dev");
    expect(await helix.getStream("9001")).toMatchObject({ id: "stream-1" });
    fake.setLive(false);
    expect(await helix.getStream("9001")).toBeNull();
    fake.setLive(true);
  });

  it("o cliente de chat do ALXclips assina e recebe o roteiro", async () => {
    const got: ChatMessage[] = [];
    const chat = connectChat({
      broadcasterId: "9001", userId: "1000", clientId: "c", getToken: async () => "t",
      wsUrl: fake.wsUrl, helixBase: fake.apiBase, onMessage: (m) => got.push(m), onStatus: () => undefined,
    });
    for (let i = 0; i < 30 && got.length < 2; i++) await new Promise((r) => setTimeout(r, 100));
    chat.close();
    expect(got.map((m) => m.text)).toEqual(["oi", "kkkk"]);
  });

  it("serve um vídeo ao vivo em MPEG-TS", async () => {
    const res = await fetch(fake.streamUrl);
    const reader = res.body!.getReader();
    let bytes = 0;
    while (bytes < 20_000) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.length;
    }
    await reader.cancel();
    expect(bytes).toBeGreaterThanOrEqual(20_000);
  }, 20_000);

  it("OAuth falso devolve o código e os tokens", async () => {
    const r = await fetch(`${fake.oauthBase}/authorize?redirect_uri=${encodeURIComponent("http://localhost:3000/cb")}&state=abc`, { redirect: "manual" });
    expect(r.status).toBe(302);
    expect(r.headers.get("location")).toBe("http://localhost:3000/cb?code=codigo-falso&state=abc");
    const t = (await (await fetch(`${fake.oauthBase}/token`, { method: "POST" })).json()) as { access_token: string; refresh_token: string };
    expect(t.access_token).toMatch(/^tok-/);
    expect(t.refresh_token).toBeTruthy();
  });
});
