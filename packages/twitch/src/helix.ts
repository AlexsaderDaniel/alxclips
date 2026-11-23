const DEFAULT_BASE = "https://api.twitch.tv/helix";

export class HelixError extends Error {
  constructor(readonly status: number, message?: string) {
    super(message ?? `Helix falhou (HTTP ${status})`);
    this.name = "HelixError";
  }
}
export class HelixAuthError extends HelixError {
  constructor() {
    super(401, "Token da Twitch recusado (401)");
    this.name = "HelixAuthError";
  }
}
export class HelixRateLimitError extends HelixError {
  constructor(readonly retryAfterMs: number) {
    super(429, "Limite de requisições da Twitch atingido (429)");
    this.name = "HelixRateLimitError";
  }
}

export interface Helix {
  getSelf(): Promise<{ id: string; login: string }>;
  getUserByLogin(login: string): Promise<{ id: string; login: string } | null>;
  /** `null` = offline. */
  getStream(userId: string): Promise<{ id: string; startedAt: number } | null>;
  getLatestArchive(userId: string): Promise<{ id: string; createdAt: number } | null>;
}

export function createHelix(o: {
  clientId: string;
  getToken: () => Promise<string>;
  baseUrl?: string;
  fetchFn?: typeof fetch;
  now?: () => number;
}): Helix {
  const base = o.baseUrl ?? DEFAULT_BASE;
  const fetchFn = o.fetchFn ?? fetch;
  const now = o.now ?? Date.now;

  /** GET com uma segunda tentativa se o token for recusado (getToken pode renová-lo). */
  async function get(path: string, params: Record<string, string> = {}): Promise<Record<string, string>[]> {
    for (let attempt = 0; attempt < 2; attempt++) {
      const url = new URL(base + path);
      for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
      const res = await fetchFn(url.toString(), {
        headers: { Authorization: `Bearer ${await o.getToken()}`, "Client-Id": o.clientId },
      });
      if (res.status === 401) {
        if (attempt === 0) continue;
        throw new HelixAuthError();
      }
      if (res.status === 429) {
        const resetSec = Number(res.headers.get("Ratelimit-Reset"));
        throw new HelixRateLimitError(Number.isFinite(resetSec) && resetSec > 0 ? Math.max(0, resetSec * 1000 - now()) : 1000);
      }
      if (!res.ok) throw new HelixError(res.status);
      return ((await res.json()) as { data?: Record<string, string>[] }).data ?? [];
    }
    throw new HelixAuthError();
  }

  return {
    async getSelf() {
      const [u] = await get("/users");
      if (!u) throw new HelixError(200, "Helix não devolveu o usuário do token");
      return { id: u.id as string, login: u.login as string };
    },
    async getUserByLogin(login) {
      const [u] = await get("/users", { login: login.toLowerCase() });
      return u ? { id: u.id as string, login: u.login as string } : null;
    },
    async getStream(userId) {
      const [s] = await get("/streams", { user_id: userId });
      return s ? { id: s.id as string, startedAt: Date.parse(s.started_at as string) } : null;
    },
    async getLatestArchive(userId) {
      const [v] = await get("/videos", { user_id: userId, type: "archive", first: "1" });
      return v ? { id: v.id as string, createdAt: Date.parse(v.created_at as string) } : null;
    },
  };
}
