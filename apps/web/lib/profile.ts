import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import type { S3Like } from "@alx/storage";
import { isCountry } from "./countries";
import { guard, json, readJson } from "./http";
import { cookieHeader, requireUser, SESSION_COOKIE } from "./session";

type Deps = { pool: Pool; secret?: string };
export type AvatarDeps = Deps & { s3: S3Like; twitchPhoto: (twitchUserId: string) => Promise<Buffer | null> };

const MAX_BYTES = 1024 * 1024;
const TYPES = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };

/** O formato pelo conteúdo: o tipo que o navegador declara não vale como prova. */
function imageKind(b: Buffer): keyof typeof TYPES | null {
  if (b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "jpg";
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  return b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP" ? "webp" : null;
}

/** Endereço da própria foto; muda a cada troca, por isso o navegador pode guardá-la. */
export const avatarUrl = (key: string | null) => (key ? `/api/account/avatar?v=${key.slice(key.lastIndexOf("/") + 1)}` : null);

const keyOf = async (pool: Pool, userId: string): Promise<string | null> => (await pool.query("SELECT avatar_key FROM users WHERE id = $1", [userId])).rows[0]?.avatar_key ?? null;

/** Troca a foto (null = remove) e apaga o arquivo anterior; a trava na linha evita sobrar arquivo em trocas simultâneas. */
async function swap(d: AvatarDeps, userId: string, key: string | null): Promise<void> {
  const r = await d.pool.query(
    "UPDATE users u SET avatar_key = $2 FROM (SELECT id, avatar_key FROM users WHERE id = $1 FOR UPDATE) o WHERE u.id = o.id RETURNING o.avatar_key AS old",
    [userId, key],
  );
  const old = r.rows[0]?.old as string | null | undefined;
  if (old) await d.s3.remove(old).catch((err) => console.error(err));
}

/** Corpo `{name}` troca o nome; `{country}` troca o país (vazio = tirar). */
export function handleProfile(req: Request, d: Deps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    const body = await readJson(req);
    if (body && "country" in body) {
      const country = body.country || null;
      if (country !== null && !isCountry(country)) return json(422, { error: "Escolha um país da lista." });
      await d.pool.query("UPDATE users SET country = $2 WHERE id = $1", [s.userId, country]);
      return json(200, { ok: true });
    }
    const raw = body?.name;
    const name = typeof raw === "string" ? raw.trim() : "";
    if (name.length < 2 || name.length > 40) return json(422, { error: "Escolha um nome com 2 a 40 letras." });
    await d.pool.query("UPDATE users SET display_name = $2 WHERE id = $1", [s.userId, name]);
    return json(200, { ok: true });
  });
}

/** A foto só sai para a própria pessoa. */
export function handleGetAvatar(req: Request, d: AvatarDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    const key = await keyOf(d.pool, s.userId);
    const file = key ? await d.s3.get(key).catch(() => null) : null;
    if (!file) return json(404, { error: "Sem foto." });
    return new Response(new Uint8Array(file), {
      headers: { "content-type": TYPES[imageKind(file) ?? "jpg"], "cache-control": "private, max-age=31536000, immutable", "x-content-type-options": "nosniff" },
    });
  });
}

/** Corpo = a imagem; ou `{"source":"twitch"}` para copiar a foto da Twitch conectada. */
export function handleSetAvatar(req: Request, d: AvatarDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    let file: Buffer;
    if (req.headers.get("content-type")?.startsWith("application/json")) {
      if ((await readJson(req))?.source !== "twitch") return json(422, { error: "Envie uma imagem." });
      const id = (await d.pool.query("SELECT twitch_user_id FROM users WHERE id = $1", [s.userId])).rows[0]?.twitch_user_id as string | null;
      if (!id) return json(409, { error: "Conecte sua conta da Twitch primeiro." });
      const photo = await d.twitchPhoto(id).catch(() => null);
      if (!photo) return json(502, { error: "Não consegui pegar a foto da Twitch agora." });
      file = photo;
    } else file = Buffer.from(await req.arrayBuffer());
    if (file.length > MAX_BYTES) return json(413, { error: "A imagem precisa ter até 1 MB." });
    const kind = imageKind(file);
    if (!kind) return json(422, { error: "Use uma imagem JPG, PNG ou WEBP." });
    const key = `avatars/${s.userId}/${randomUUID()}.${kind}`;
    await d.s3.put(key, file);
    await swap(d, s.userId, key);
    return json(200, { avatar: avatarUrl(key) });
  });
}

export function handleRemoveAvatar(req: Request, d: AvatarDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    await swap(d, s.userId, null);
    return json(200, { ok: true });
  });
}

/** Sobe a versão da sessão: todo cookie já entregue, inclusive o deste navegador, deixa de valer. */
export function handleLogoutAll(req: Request, d: Deps & { secureCookies: boolean }): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    await d.pool.query("UPDATE users SET session_version = session_version + 1 WHERE id = $1", [s.userId]);
    const res = json(200, { ok: true });
    res.headers.append("set-cookie", cookieHeader(SESSION_COOKIE, "", { maxAgeSec: 0, secure: d.secureCookies }));
    return res;
  });
}
