import { describe, expect, it } from "vitest";
import { createHelix, getLiveUserIds, getUserProfiles, HelixAuthError, HelixError, HelixRateLimitError } from "../src/helix";

const NOW = 1_700_000_000_000;
type Call = { url: URL; headers: Record<string, string> };

function setup(responses: Response[]) {
  const calls: Call[] = [];
  let tokens = 0;
  const fetchFn = (async (url: string, init: RequestInit) => {
    calls.push({ url: new URL(url), headers: init.headers as Record<string, string> });
    const r = responses.shift();
    if (!r) throw new Error("resposta não programada");
    return r;
  }) as unknown as typeof fetch;
  const helix = createHelix({
    clientId: "cid",
    getToken: async () => `tok${++tokens}`,
    fetchFn,
    now: () => NOW,
  });
  return { helix, calls, tokensRequested: () => tokens };
}
const json = (data: unknown, init: ResponseInit = {}) => new Response(JSON.stringify({ data }), { status: 200, ...init });

describe("Helix", () => {
  it("getUserByLogin consulta em minúsculo, envia os cabeçalhos e devolve id e login", async () => {
    const { helix, calls } = setup([json([{ id: "123", login: "canal_x", display_name: "Canal_X" }])]);
    expect(await helix.getUserByLogin("Canal_X")).toEqual({ id: "123", login: "canal_x" });
    expect(calls[0]?.url.pathname).toBe("/helix/users");
    expect(calls[0]?.url.searchParams.get("login")).toBe("canal_x");
    expect(calls[0]?.headers).toMatchObject({ Authorization: "Bearer tok1", "Client-Id": "cid" });
  });

  it("getUserByLogin devolve null quando o canal não existe", async () => {
    expect(await setup([json([])]).helix.getUserByLogin("nao_existe")).toBeNull();
  });

  it("getSelf pede /users sem parâmetros", async () => {
    const { helix, calls } = setup([json([{ id: "9", login: "eu" }])]);
    expect(await helix.getSelf()).toEqual({ id: "9", login: "eu" });
    expect([...(calls[0]?.url.searchParams.keys() ?? [])]).toEqual([]);
  });

  it("getSelf devolve quando a conta foi criada", async () => {
    const { helix } = setup([json([{ id: "9", login: "eu", created_at: "2020-05-01T10:00:00Z" }])]);
    expect(await helix.getSelf()).toEqual({ id: "9", login: "eu", createdAt: Date.parse("2020-05-01T10:00:00Z") });
  });

  it("getStream devolve null offline e startedAt em epoch ms quando no ar", async () => {
    expect(await setup([json([])]).helix.getStream("1")).toBeNull();
    const { helix, calls } = setup([json([{ id: "s1", user_id: "1", type: "live", started_at: "2026-11-23T20:00:00Z" }])]);
    expect(await helix.getStream("1")).toEqual({ id: "s1", startedAt: Date.parse("2026-11-23T20:00:00Z") });
    expect(calls[0]?.url.searchParams.get("user_id")).toBe("1");
  });

  it("getLatestArchive pede o arquivo mais recente e devolve createdAt em epoch ms", async () => {
    const { helix, calls } = setup([json([{ id: "v9", created_at: "2026-11-23T19:00:00Z" }])]);
    expect(await helix.getLatestArchive("1")).toEqual({ id: "v9", createdAt: Date.parse("2026-11-23T19:00:00Z") });
    const q = calls[0]?.url.searchParams;
    expect([q?.get("user_id"), q?.get("type"), q?.get("first")]).toEqual(["1", "archive", "1"]);
    expect(await setup([json([])]).helix.getLatestArchive("1")).toBeNull();
  });

  it("401 seguido de 200 pede o token de novo uma vez e devolve o resultado", async () => {
    const { helix, calls, tokensRequested } = setup([new Response("{}", { status: 401 }), json([{ id: "1", login: "a" }])]);
    expect(await helix.getUserByLogin("a")).toEqual({ id: "1", login: "a" });
    expect(tokensRequested()).toBe(2);
    expect(calls[1]?.headers.Authorization).toBe("Bearer tok2");
  });

  it("dois 401 seguidos lançam HelixAuthError", async () => {
    const { helix } = setup([new Response("{}", { status: 401 }), new Response("{}", { status: 401 })]);
    await expect(helix.getUserByLogin("a")).rejects.toBeInstanceOf(HelixAuthError);
  });

  it("429 lança HelixRateLimitError com o tempo até o reset", async () => {
    const reset = String(NOW / 1000 + 12);
    const { helix } = setup([new Response("{}", { status: 429, headers: { "Ratelimit-Reset": reset } })]);
    await expect(helix.getStream("1")).rejects.toMatchObject({ name: "HelixRateLimitError", retryAfterMs: 12_000 });
    expect(HelixRateLimitError.prototype).toBeInstanceOf(Error);
  });

  it("outros erros HTTP lançam HelixError com o status", async () => {
    const { helix } = setup([new Response("{}", { status: 500 })]);
    await expect(helix.getStream("1")).rejects.toMatchObject({ status: 500 });
    expect(HelixError.prototype).toBeInstanceOf(Error);
  });
});

describe("getLiveUserIds", () => {
  it("consulta vários canais num único Get Streams e devolve só os que estão ao vivo", async () => {
    let url = "";
    const fetchFn = (async (u: string) => {
      url = u;
      return new Response(JSON.stringify({ data: [{ user_id: "2", id: "s", started_at: "2026-11-23T12:00:00Z" }] }), { status: 200 });
    }) as unknown as typeof fetch;
    const live = await getLiveUserIds({ clientId: "c", getToken: async () => "t", fetchFn }, ["1", "2", "3"]);
    const q = new URL(url).searchParams;
    expect(new URL(url).pathname).toBe("/helix/streams");
    expect(q.getAll("user_id")).toEqual(["1", "2", "3"]);
    expect(q.get("first")).toBe("100");
    expect([...live]).toEqual(["2"]);
  });

  it("mais de 100 ids lança erro (o chamador divide em lotes)", async () => {
    await expect(getLiveUserIds({ clientId: "c", getToken: async () => "t" }, Array.from({ length: 101 }, (_, i) => String(i)))).rejects.toThrow(/100/);
  });
});

describe("foto de perfil do canal", () => {
  it("getUserByLogin também devolve a URL da foto (profile_image_url)", async () => {
    const { helix } = setup([json([{ id: "5", login: "canal_x", profile_image_url: "https://static-cdn.jtvnw.net/x-70x70.png" }])]);
    expect(await helix.getUserByLogin("canal_x")).toEqual({ id: "5", login: "canal_x", profileImageUrl: "https://static-cdn.jtvnw.net/x-70x70.png" });
  });

  it("getUserProfiles busca vários canais de uma vez e devolve id -> foto (sem foto = ausente)", async () => {
    let url = "";
    const fetchFn = (async (u: string) => {
      url = u;
      return new Response(JSON.stringify({ data: [{ id: "1", profile_image_url: "https://img/1.png" }, { id: "2", profile_image_url: "" }] }), { status: 200 });
    }) as unknown as typeof fetch;
    const map = await getUserProfiles({ clientId: "c", getToken: async () => "t", fetchFn }, ["1", "2", "3"]);
    expect(new URL(url).pathname).toBe("/helix/users");
    expect(new URL(url).searchParams.getAll("id")).toEqual(["1", "2", "3"]);
    expect([...map.entries()]).toEqual([["1", "https://img/1.png"]]);
  });

  it("getUserProfiles: lista vazia não chama a API; mais de 100 ids lança erro", async () => {
    expect((await getUserProfiles({ clientId: "c", getToken: async () => "t" }, [])).size).toBe(0);
    await expect(getUserProfiles({ clientId: "c", getToken: async () => "t" }, Array.from({ length: 101 }, (_, i) => String(i)))).rejects.toThrow(/100/);
  });
});
