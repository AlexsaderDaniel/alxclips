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

/** O que a observação de chat e o início de monitor usam (os clipes ficam em Helix completo). */
export type HelixCore = Pick<Helix, "getSelf" | "getUserByLogin" | "getStream" | "getLatestArchive">;

export interface Helix {
  /** `createdAt` = quando a conta da Twitch foi criada (epoch ms). */
  getSelf(): Promise<{ id: string; login: string; createdAt?: number }>;
  getUserByLogin(login: string): Promise<{ id: string; login: string; profileImageUrl?: string } | null>;
  /** `null` = offline. */
  getStream(userId: string): Promise<{ id: string; startedAt: number } | null>;
  getLatestArchive(userId: string): Promise<{ id: string; createdAt: number } | null>;
  /** Create Clip (precisa de clips:edit). `durationSec` fica entre 5 e 60. A canal fora do ar, a API responde 404. */
  createClip(broadcasterId: string, durationSec: number): Promise<{ clipId: string }>;
  /** Get Clips por id. `null` enquanto o clipe ainda não existe. */
  getClip(clipId: string): Promise<{ id: string; duration: number } | null>;
  /** Get Clips Download (precisa de editor:manage:clips ou channel:manage:clips). `null` se o clipe não vier na lista. */
  getClipDownload(editorId: string, broadcasterId: string, clipId: string): Promise<{ landscapeUrl: string | null; portraitUrl: string | null } | null>;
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
  async function get(path: string, params: Record<string, string> = {}, method: "GET" | "POST" = "GET"): Promise<Record<string, string>[]> {
    for (let attempt = 0; attempt < 2; attempt++) {
      const url = new URL(base + path);
      for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
      const res = await fetchFn(url.toString(), {
        method,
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
      return { id: u.id as string, login: u.login as string, ...(u.created_at ? { createdAt: Date.parse(u.created_at) } : {}) };
    },
    async getUserByLogin(login) {
      const [u] = await get("/users", { login: login.toLowerCase() });
      return u ? { id: u.id as string, login: u.login as string, ...(u.profile_image_url ? { profileImageUrl: u.profile_image_url as string } : {}) } : null;
    },
    async getStream(userId) {
      const [s] = await get("/streams", { user_id: userId });
      return s ? { id: s.id as string, startedAt: Date.parse(s.started_at as string) } : null;
    },
    async createClip(broadcasterId, durationSec) {
      const duration = Math.min(60, Math.max(5, Math.round(durationSec * 10) / 10));
      const [c] = await get("/clips", { broadcaster_id: broadcasterId, duration: String(duration) }, "POST");
      if (!c) throw new HelixError(202, "Create Clip não devolveu o clipe");
      return { clipId: c.id as string };
    },
    async getClip(clipId) {
      const [c] = await get("/clips", { id: clipId });
      return c ? { id: c.id as string, duration: Number(c.duration) } : null;
    },
    async getClipDownload(editorId, broadcasterId, clipId) {
      const [d] = await get("/clips/downloads", { editor_id: editorId, broadcaster_id: broadcasterId, clip_id: clipId });
      if (!d) return null;
      return {
        landscapeUrl: (d.landscape_download_url as string | null) ?? null,
        portraitUrl: (d.portrait_download_url as string | null) ?? null,
      };
    },
    async getLatestArchive(userId) {
      const [v] = await get("/videos", { user_id: userId, type: "archive", first: "1" });
      return v ? { id: v.id as string, createdAt: Date.parse(v.created_at as string) } : null;
    },
  };
}

/** Foto de perfil de vários canais num único Get Users (até 100 ids): id -> URL. Canal sem foto não aparece no resultado. */
export async function getUserProfiles(
  o: { clientId: string; getToken: () => Promise<string>; baseUrl?: string; fetchFn?: typeof fetch },
  userIds: string[],
): Promise<Map<string, string>> {
  if (userIds.length > 100) throw new Error("Get Users aceita no máximo 100 canais por consulta");
  if (userIds.length === 0) return new Map();
  const url = new URL((o.baseUrl ?? DEFAULT_BASE) + "/users");
  for (const id of userIds) url.searchParams.append("id", id);
  const res = await (o.fetchFn ?? fetch)(url.toString(), {
    headers: { Authorization: `Bearer ${await o.getToken()}`, "Client-Id": o.clientId },
  });
  if (res.status === 401) throw new HelixAuthError();
  if (res.status === 429) throw new HelixRateLimitError(1000);
  if (!res.ok) throw new HelixError(res.status);
  const body = (await res.json()) as { data?: { id: string; profile_image_url?: string }[] };
  return new Map((body.data ?? []).filter((u) => u.profile_image_url).map((u) => [u.id, u.profile_image_url as string]));
}

/** Quais destes canais estão ao vivo? Um único Get Streams (até 100 ids). */
export async function getLiveUserIds(
  o: { clientId: string; getToken: () => Promise<string>; baseUrl?: string; fetchFn?: typeof fetch },
  userIds: string[],
): Promise<Set<string>> {
  if (userIds.length > 100) throw new Error("Get Streams aceita no máximo 100 canais por consulta");
  if (userIds.length === 0) return new Set();
  const url = new URL((o.baseUrl ?? DEFAULT_BASE) + "/streams");
  for (const id of userIds) url.searchParams.append("user_id", id);
  url.searchParams.set("first", "100");
  const res = await (o.fetchFn ?? fetch)(url.toString(), {
    headers: { Authorization: `Bearer ${await o.getToken()}`, "Client-Id": o.clientId },
  });
  if (res.status === 401) throw new HelixAuthError();
  if (res.status === 429) throw new HelixRateLimitError(1000);
  if (!res.ok) throw new HelixError(res.status);
  const body = (await res.json()) as { data?: { user_id: string }[] };
  return new Set((body.data ?? []).map((s) => s.user_id));
}