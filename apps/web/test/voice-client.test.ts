import { describe, expect, it } from "vitest";
import { createProjectWithVoice, formatSeconds, requestVoice, voiceFileName } from "../lib/voice-client";

describe("voz no navegador", () => {
  it("formatSeconds escreve a duração com vírgula", () => {
    expect(formatSeconds(2000)).toBe("2 s");
    expect(formatSeconds(6360)).toBe("6,4 s");
    expect(formatSeconds(0)).toBe("0 s");
  });

  it("voiceFileName usa a hora no nome do arquivo", () => {
    expect(voiceFileName(new Date(2026, 10, 25, 9, 5, 7))).toBe("voz-ia-090507.wav");
  });

  it("requestVoice devolve o áudio e a duração; erro do servidor vira a mensagem dele", async () => {
    const ok = (async () => new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { "content-type": "audio/wav", "x-duration-ms": "1500" } })) as typeof fetch;
    const r = await requestVoice("oi", "pf_dora", ok);
    expect(r.durationMs).toBe(1500);
    expect(r.blob.size).toBe(3);
    const bad = (async () => new Response(JSON.stringify({ error: "A voz não está disponível agora." }), { status: 503, headers: { "content-type": "application/json" } })) as typeof fetch;
    await expect(requestVoice("oi", "pf_dora", bad)).rejects.toThrow("A voz não está disponível agora.");
    const mudo = (async () => new Response("", { status: 500 })) as typeof fetch;
    await expect(requestVoice("oi", "pf_dora", mudo)).rejects.toThrow(/gerar a voz/i);
  });

  it("createProjectWithVoice cria o projeto, sobe o áudio, registra o asset e devolve o id", async () => {
    const calls: { url: string; method: string; headers: Record<string, string>; body: unknown }[] = [];
    const fake = (async (url: string, init: RequestInit = {}) => {
      const headers = (init.headers ?? {}) as Record<string, string>;
      calls.push({ url, method: init.method ?? "GET", headers, body: init.body });
      if (url === "/api/projects" && init.method === "POST") return Response.json({ id: "p1" }, { status: 201 });
      if (url.startsWith("/api/projects/p1/assets")) return Response.json({ assetId: "a1", kind: "audio", storageKey: "uploads/u/a1.wav" }, { status: 201 });
      if (url === "/api/projects/p1" && (init.method ?? "GET") === "GET") return Response.json({ doc: { id: "p1", revision: 1, assets: [], tracks: [] }, revision: 1 });
      if (url === "/api/projects/p1" && init.method === "PUT") return Response.json({ revision: 2 });
      return new Response("", { status: 404 });
    }) as typeof fetch;
    const id = await createProjectWithVoice(new Blob([new Uint8Array(10)], { type: "audio/wav" }), 2500, "voz-ia-1.wav", fake, () => "11111111-1111-4111-8111-111111111111");
    expect(id).toBe("p1");
    expect(calls.map((c) => `${c.method} ${c.url.split("?")[0]}`)).toEqual(["POST /api/projects", "POST /api/projects/p1/assets", "GET /api/projects/p1", "PUT /api/projects/p1"]);
    const up = calls[1]!;
    expect(up.url).toContain("id=11111111-1111-4111-8111-111111111111");
    expect(up.url).toContain("durationMs=2500");
    expect(up.headers["content-type"]).toBe("audio/wav");
    const put = calls[3]!;
    expect(put.headers["if-match"]).toBe("1");
    expect(JSON.parse(put.body as string).assets).toEqual([
      { id: "11111111-1111-4111-8111-111111111111", kind: "audio", origin: "upload", storageKey: "uploads/u/a1.wav", durationMs: 2500, hasAudio: true, createdBy: { kind: "user", actor: "user" } },
    ]);
  });

  it("createProjectWithVoice para no primeiro erro e explica", async () => {
    const fail = (async () => Response.json({ error: "Limite atingido." }, { status: 403 })) as typeof fetch;
    await expect(createProjectWithVoice(new Blob([]), 1000, "x.wav", fail, () => "11111111-1111-4111-8111-111111111111")).rejects.toThrow("Limite atingido.");
  });
});
