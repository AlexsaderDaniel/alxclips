import { describe, expect, it } from "vitest";
import { createHelix, HelixError } from "../src/helix";

type Call = { method: string; url: URL; auth: string | null; clientId: string | null };
function setup(responses: Response[]) {
  const calls: Call[] = [];
  const fetchFn = (async (u: string, init: RequestInit = {}) => {
    const h = new Headers(init.headers);
    calls.push({ method: init.method ?? "GET", url: new URL(u), auth: h.get("authorization"), clientId: h.get("client-id") });
    return responses.shift() ?? new Response("{}", { status: 500 });
  }) as unknown as typeof fetch;
  const helix = createHelix({ clientId: "cid", getToken: async () => "USERTOK", fetchFn, baseUrl: "https://api.test/helix" });
  return { helix, calls };
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe("createClip", () => {
  it("POST /clips com broadcaster_id e duration, token de usuário; devolve o id", async () => {
    const { helix, calls } = setup([json({ data: [{ id: "ClipSlug", edit_url: "https://x/edit" }] }, 202)]);
    expect(await helix.createClip("141", 45)).toEqual({ clipId: "ClipSlug" });
    expect(calls[0]).toMatchObject({ method: "POST", auth: "Bearer USERTOK", clientId: "cid" });
    expect(calls[0]!.url.pathname).toBe("/helix/clips");
    expect(calls[0]!.url.searchParams.get("broadcaster_id")).toBe("141");
    expect(calls[0]!.url.searchParams.get("duration")).toBe("45");
  });

  it("limita a duração entre 5 e 60 s", async () => {
    const a = setup([json({ data: [{ id: "a", edit_url: "" }] }, 202)]);
    await a.helix.createClip("1", 120);
    expect(a.calls[0]!.url.searchParams.get("duration")).toBe("60");
    const b = setup([json({ data: [{ id: "b", edit_url: "" }] }, 202)]);
    await b.helix.createClip("1", 1);
    expect(b.calls[0]!.url.searchParams.get("duration")).toBe("5");
  });

  it("403 vira HelixError com status 403", async () => {
    const { helix } = setup([json({}, 403)]);
    await expect(helix.createClip("1", 30)).rejects.toMatchObject({ status: 403 });
  });
});

describe("getClip", () => {
  it("devolve o clipe quando existe", async () => {
    const { helix, calls } = setup([json({ data: [{ id: "c1", duration: 29.9 }] })]);
    expect(await helix.getClip("c1")).toEqual({ id: "c1", duration: 29.9 });
    expect(calls[0]!.url.searchParams.get("id")).toBe("c1");
  });

  it("devolve null enquanto o clipe ainda não existe", async () => {
    const { helix } = setup([json({ data: [] })]);
    expect(await helix.getClip("c1")).toBeNull();
  });
});

describe("getClipDownload", () => {
  it("envia editor_id, broadcaster_id e clip_id e devolve as duas URLs", async () => {
    const { helix, calls } = setup([json({ data: [{ clip_id: "c1", landscape_download_url: "https://cdn/l.mp4", portrait_download_url: null }] })]);
    expect(await helix.getClipDownload("7", "7", "c1")).toEqual({ landscapeUrl: "https://cdn/l.mp4", portraitUrl: null });
    const q = calls[0]!.url;
    expect(q.pathname).toBe("/helix/clips/downloads");
    expect([q.searchParams.get("editor_id"), q.searchParams.get("broadcaster_id"), q.searchParams.get("clip_id")]).toEqual(["7", "7", "c1"]);
  });

  it("clipe fora da lista (não achado/sem acesso) => null", async () => {
    const { helix } = setup([json({ data: [] })]);
    expect(await helix.getClipDownload("7", "7", "c1")).toBeNull();
  });

  it("403 (não é editor) vira HelixError 403", async () => {
    const { helix } = setup([json({}, 403)]);
    const err = await helix.getClipDownload("7", "7", "c1").catch((e) => e);
    expect(err).toBeInstanceOf(HelixError);
    expect(err.status).toBe(403);
  });
});