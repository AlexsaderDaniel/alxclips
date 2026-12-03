// Limite de pedidos por IP (docs/superpowers/specs/2026-11-29-limite-e-termos-design.md).
// shortcut: contagem em memória por janela fixa e por IP inteiro; zera ao reiniciar e não vale com dois servidores
// (aí passa para o Redis). Quem tem muitos IPv6 escapa; ataque grande pede um serviço na frente (Cloudflare).

const WINDOW_MS = 60_000;
const MESSAGE = "Muitos pedidos. Espere um minuto.";

/** O último valor de X-Forwarded-For é o que o Caddy escreve; os anteriores vêm do visitante. */
export const clientIp = (req: Request): string => req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "local";

function bucket(method: string, path: string): [name: string, max: number] {
  if (path.startsWith("/api/auth/") && method === "GET") return ["login", 20];
  if (method === "GET" || method === "HEAD") return ["read", 600];
  if (path === "/api/voice") return ["voice", 10];
  if (path.startsWith("/api/subscriptions")) return ["subscribe", 10]; // barra quem testa cartão roubado
  if (/^\/api\/projects\/[^/]+\/exports\/?$/.test(path)) return ["export", 10];
  if (/^\/api\/projects\/[^/]+\/assets\/?$/.test(path)) return ["upload", 30];
  return ["write", 120];
}

/** Devolve a resposta 429 quando o IP passou do limite; null deixa o pedido seguir. */
export function createLimiter(now: () => number = Date.now) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  let sweepAt = 0;
  return (req: Request): Response | null => {
    const t = now();
    if (t >= sweepAt) {
      for (const [k, v] of hits) if (v.resetAt <= t) hits.delete(k);
      sweepAt = t + WINDOW_MS;
    }
    const { pathname: raw } = new URL(req.url);
    // O Next roteia pelo caminho decodificado (uma vez): /api/%76oice chega em /api/voice. Vale o limite mais estrito dos dois.
    let pathname = raw;
    try {
      pathname = decodeURIComponent(raw);
    } catch {} // sequência inválida: o Next também não decodifica, então fica o caminho cru
    const [a, b] = [bucket(req.method, raw), bucket(req.method, pathname)];
    const [name, max] = b[1] < a[1] ? b : a;
    const key = `${name} ${clientIp(req)}`;
    let hit = hits.get(key);
    if (!hit || hit.resetAt <= t) hits.set(key, (hit = { count: 0, resetAt: t + WINDOW_MS }));
    if (++hit.count <= max) return null;
    const api = pathname.startsWith("/api/") && name !== "login";
    return new Response(api ? JSON.stringify({ error: MESSAGE }) : MESSAGE, {
      status: 429,
      headers: {
        "content-type": `${api ? "application/json" : "text/plain"}; charset=utf-8`,
        "retry-after": String(Math.ceil((hit.resetAt - t) / 1000)),
      },
    });
  };
}

export const limit = createLimiter();
