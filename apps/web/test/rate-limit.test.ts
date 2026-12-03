import { describe, expect, it } from "vitest";
import { createLimiter } from "../lib/rate-limit";
import { config } from "../proxy";

const req = (method: string, path: string, ip = "1.1.1.1") => new Request(`http://x${path}`, { method, headers: { "x-forwarded-for": ip } });
const passes = (limit: (r: Request) => Response | null, r: () => Request) => {
  let n = 0;
  while (n < 1000 && !limit(r())) n++;
  return n;
};

describe("limite de pedidos", () => {
  it.each([
    ["entrar", "GET", "/api/auth/login", 20],
    ["voltar da Twitch", "GET", "/api/auth/callback?code=1", 20],
    ["Voz IA", "POST", "/api/voice", 10],
    ["assinar", "POST", "/api/subscriptions", 10],
    ["exportar", "POST", "/api/projects/abc/exports", 10],
    ["enviar arquivo", "POST", "/api/projects/abc/assets", 30],
    ["outras alterações", "DELETE", "/api/monitors/abc", 120],
    ["abrir telas", "GET", "/app", 600],
    ["ler pela API", "GET", "/api/moments", 600],
  ])("%s: %s %s aceita até %i por minuto", (_n, method, path, max) => {
    expect(passes(createLimiter(() => 0), () => req(method, path))).toBe(max);
  });

  // O Next decodifica o caminho antes de rotear: estas grafias chegam nas mesmas rotas e têm o mesmo limite.
  it.each([
    ["Voz IA", "POST", "/api/%76oice", 10],
    ["Voz IA (letra minúscula no hex)", "POST", "/api/vo%69ce", 10],
    ["Voz IA com o /api codificado", "POST", "/%61pi/voice", 10],
    ["assinar", "POST", "/api/%73ubscriptions", 10],
    ["exportar", "POST", "/api/projects/abc/%65xports", 10],
    ["exportar (barra codificada)", "POST", "/api/projects/abc%2Fexports", 10],
    ["enviar arquivo", "POST", "/api/projects/abc/%61ssets", 30],
    ["entrar", "GET", "/api/%61uth/login", 20],
    ["voltar da Twitch", "GET", "/api/auth%2Fcallback?code=1", 20],
  ])("codificado, %s: %s %s aceita até %i por minuto", (_n, method, path, max) => {
    expect(passes(createLimiter(() => 0), () => req(method, path))).toBe(max);
  });

  it("sequência inválida não muda o balde que o pedido já tinha", () => {
    for (const [method, path, max] of [
      ["POST", "/api/voice%zz", 120],
      ["POST", "/api/%zz", 120],
      ["GET", "/api/moments/%zz", 600],
      ["GET", "/api/auth/login%zz", 20],
    ] as const) expect(passes(createLimiter(() => 0), () => req(method, path)), path).toBe(max);
  });

  it("a grafia codificada divide a mesma contagem da normal", () => {
    const limit = createLimiter(() => 0);
    for (let i = 0; i < 10; i++) limit(req("POST", "/api/voice"));
    expect(limit(req("POST", "/api/%76oice"))?.status).toBe(429);
  });

  it("o 429 da grafia codificada tem o mesmo tipo de corpo (JSON na API, texto ao entrar)", async () => {
    const limit = createLimiter(() => 0);
    for (let i = 0; i < 10; i++) limit(req("POST", "/%61pi/voice"));
    expect((await limit(req("POST", "/%61pi/voice"))!.json()).error).toBe("Muitos pedidos. Espere um minuto.");
    for (let i = 0; i < 20; i++) limit(req("GET", "/api/%61uth/login"));
    expect(limit(req("GET", "/api/%61uth/login"))!.headers.get("content-type")).toContain("text/plain");
  });

  it("responde 429 em português e libera depois de um minuto", async () => {
    let now = 0;
    const limit = createLimiter(() => now);
    for (let i = 0; i < 10; i++) limit(req("POST", "/api/voice"));
    now = 15_000;
    const blocked = limit(req("POST", "/api/voice"))!;
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toBe("45");
    expect(await blocked.json()).toEqual({ error: "Muitos pedidos. Espere um minuto." });
    now = 60_000;
    expect(limit(req("POST", "/api/voice"))).toBeNull();
  });

  it("quem abre pelo navegador (entrar, telas) lê texto, não JSON", async () => {
    const limit = createLimiter(() => 0);
    for (let i = 0; i < 20; i++) limit(req("GET", "/api/auth/login"));
    const blocked = limit(req("GET", "/api/auth/login"))!;
    expect(blocked.headers.get("content-type")).toContain("text/plain");
    expect(await blocked.text()).toBe("Muitos pedidos. Espere um minuto.");
  });

  it("conta cada IP separado e só confia no último X-Forwarded-For (o do Caddy)", () => {
    const limit = createLimiter(() => 0);
    for (let i = 0; i < 10; i++) limit(req("POST", "/api/voice", `9.9.9.${i}, 1.1.1.1`));
    expect(limit(req("POST", "/api/voice", "8.8.8.8, 1.1.1.1"))?.status).toBe(429);
    expect(limit(req("POST", "/api/voice", "2.2.2.2"))).toBeNull();
  });
});

describe("onde o proxy passa", () => {
  const covered = (path: string) => config.matcher.some((m) => new RegExp(`^${m}$`).test(path));

  it("telas e API, menos o envio de arquivo (o proxy cortaria acima de 10 MB; a rota limita sozinha)", () => {
    for (const p of ["/", "/app", "/app/cortes", "/admin/financeiro", "/api/voice", "/api/projects/abc/exports", "/api/auth/login"]) expect(covered(p), p).toBe(true);
    for (const p of ["/api/projects/abc/assets", "/api/projects/abc/assets/", "/_next/static/a.js", "/editor/index.html", "/editor/assets/x", "/mascote/joinha.webp"]) expect(covered(p), p).toBe(false);
  });

  it("o envio escrito com %-codes não escapa do proxy (o Next casa o caminho cru ou o decodificado; vale o limite de envio)", () => {
    expect(covered("/api/projects/abc/%61ssets")).toBe(true);
  });
});
