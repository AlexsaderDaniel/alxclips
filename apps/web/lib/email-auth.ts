import { createHash, randomBytes } from "node:crypto";
import type { Pool } from "pg";
import { reserve } from "./attempts";
import { verifyCaptcha } from "./captcha";
import type { EmailConfig, WebConfig } from "./config";
import { isCountry } from "./countries";
import { guard, json, readJson } from "./http";
import { linkEmail, mailer, type Send } from "./mail";
import { dummyHash, hashPassword, verifyPassword } from "./password";
import { clientIp } from "./rate-limit";
import { cookieHeader, requireUser, sealSession, SESSION_COOKIE, SESSION_TTL_SEC, type Session } from "./session";
import { TERMS_VERSION } from "./terms";

export type EmailAuthDeps = { pool: Pool; cfg: WebConfig; fetchFn?: typeof fetch; now?: () => number; send?: Send };

const LINK_TTL_MS = 3600_000;
const MIN = 60_000;
const SENT = "Se estiver tudo certo, enviamos um link para o seu e-mail.";
const WRONG = "E-mail ou senha incorretos.";
const SUSPENDED = "Sua conta está suspensa. Fale com o administrador.";
const DEAD_LINK = "Esse link não vale mais. Peça um novo.";

const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");

function cleanEmail(v: unknown): string | null {
  const e = typeof v === "string" ? v.trim().toLowerCase() : "";
  return e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : null;
}

type Ctx = { email: EmailConfig; body: Record<string, unknown>; now: Date; ip: string };

/** O que as três rotas têm em comum: recusa sem as chaves e lê o corpo. */
function route(req: Request, d: EmailAuthDeps, fn: (c: Ctx) => Promise<Response>): Promise<Response> {
  return guard(async () => {
    const email = d.cfg.email;
    if (!email) return json(503, { error: "A entrada por e-mail ainda não está disponível." });
    return fn({ email, body: (await readJson(req)) ?? {}, now: new Date(d.now?.() ?? Date.now()), ip: clientIp(req) });
  });
}

const captchaOk = (c: Ctx, d: EmailAuthDeps) => verifyCaptcha(c.body.captcha, c.ip, c.email.secretKey, d.fetchFn);
const robot = () => json(400, { error: "Confirme que você não é um robô e tente de novo." });

async function signedIn(d: EmailAuthDeps, s: Session): Promise<Response> {
  const res = json(200, { ok: true });
  res.headers.append("set-cookie", cookieHeader(SESSION_COOKIE, await sealSession(s, d.cfg.sessionSecret), { maxAgeSec: SESSION_TTL_SEC, secure: d.cfg.secureCookies }));
  return res;
}

/** Cria o link de uma hora para o e-mail (os anteriores deixam de valer) e manda. */
async function sendLink(d: EmailAuthDeps, c: Ctx, to: string): Promise<Response> {
  const hour = 60 * MIN;
  const token = randomBytes(32).toString("base64url");
  await d.pool.query("DELETE FROM auth_tokens WHERE email = $1 OR expires_at < $2", [to, new Date(c.now.getTime() - 24 * hour)]);
  await d.pool.query("INSERT INTO auth_tokens (token_hash, email, expires_at) VALUES ($1,$2,$3)", [hashToken(token), to, new Date(c.now.getTime() + LINK_TTL_MS)]);
  // a origem vem da configuração, nunca do cabeçalho Host do pedido
  const link = `${new URL(d.cfg.redirectUri).origin}/senha?token=${token}`;
  try {
    const m = linkEmail(link);
    await (d.send ?? mailer(c.email))(to, m.subject, m.text, m.html);
  } catch (err) {
    console.error(err);
    return json(502, { error: "Não consegui enviar o e-mail agora. Tente de novo em instantes." });
  }
  return json(200, { message: SENT });
}

/** "Criar conta" e "Esqueci a senha": manda o link. A resposta é a mesma com ou sem conta. */
export function handleLink(req: Request, d: EmailAuthDeps): Promise<Response> {
  return route(req, d, async (c) => {
    const to = cleanEmail(c.body.email);
    if (!to) return json(422, { error: "Digite um e-mail válido." });
    if (!(await captchaOk(c, d))) return robot();
    const hour = 60 * MIN;
    if (!(await reserve(d.pool, [{ key: `link:ip:${c.ip}`, max: 5, windowMs: hour }, { key: `link:email:${to}`, max: 3, windowMs: hour }], c.now))) {
      return json(429, { error: "Muitos pedidos. Tente de novo mais tarde." });
    }
    return sendLink(d, c, to);
  });
}

/** Trocar a senha de dentro da conta: já está logado, então sem captcha; o teto por e-mail é o mesmo. */
export function handlePasswordLink(req: Request, d: EmailAuthDeps): Promise<Response> {
  return route(req, d, async (c) => {
    const s = await requireUser(req, { pool: d.pool, secret: d.cfg.sessionSecret });
    const to = (await d.pool.query("SELECT lower(email) AS email FROM users WHERE id = $1", [s.userId])).rows[0]?.email as string | null;
    if (!to) return json(409, { error: "Sua conta não tem e-mail: ela entra pela Twitch." });
    if (!(await reserve(d.pool, [{ key: `link:email:${to}`, max: 3, windowMs: 60 * MIN }], c.now))) return json(429, { error: "Muitos pedidos. Tente de novo mais tarde." });
    return sendLink(d, c, to);
  });
}

/** Para a página /senha: o link ainda vale? É conta nova (pede nome e aceite)? Não gasta o link. */
export async function tokenInfo(pool: Pool, token: string, now: Date = new Date()): Promise<{ email: string; isNew: boolean } | null> {
  const r = await pool.query(
    `SELECT t.email, (u.id IS NULL) AS "isNew" FROM auth_tokens t LEFT JOIN users u ON lower(u.email) = t.email
     WHERE t.token_hash = $1 AND t.used_at IS NULL AND t.expires_at > $2`,
    [hashToken(token), now],
  );
  return r.rows[0] ?? null;
}

/** Envio do formulário de /senha: cria a conta ou troca a senha, gasta o link e já entra. */
export function handleSetPassword(req: Request, d: EmailAuthDeps): Promise<Response> {
  return route(req, d, async (c) => {
    const { token, password, name, accept } = c.body;
    const country = c.body.country || null; // opcional
    if (typeof password !== "string" || password.length < 8 || password.length > 200) return json(422, { error: "A senha precisa ter de 8 a 200 caracteres." });
    if (typeof token !== "string" || !(await tokenInfo(d.pool, token, c.now))) return json(410, { error: DEAD_LINK });
    const passwordHash = await hashPassword(password);
    const client = await d.pool.connect();
    try {
      await client.query("BEGIN");
      // a trava na linha do link faz o segundo clique esperar e depois não achar nada
      const t = (await client.query("SELECT email FROM auth_tokens WHERE token_hash = $1 AND used_at IS NULL AND expires_at > $2 FOR UPDATE", [hashToken(token), c.now])).rows[0];
      const refuse = async (status: number, error: string) => {
        await client.query("ROLLBACK");
        return json(status, { error });
      };
      if (!t) return await refuse(410, DEAD_LINK);
      let user = (await client.query("SELECT id, role, status FROM users WHERE lower(email) = $1 FOR UPDATE", [t.email])).rows[0];
      if (user?.status === "suspended") return await refuse(403, SUSPENDED);
      if (user) {
        user = (await client.query("UPDATE users SET password_hash = $2, session_version = session_version + 1 WHERE id = $1 RETURNING id, role, session_version", [user.id, passwordHash])).rows[0];
      } else {
        const shown = typeof name === "string" ? name.trim() : "";
        if (shown.length < 2 || shown.length > 40) return await refuse(422, "Escolha um nome com 2 a 40 letras.");
        if (country !== null && !isCountry(country)) return await refuse(422, "Escolha um país da lista.");
        if (accept !== true) return await refuse(422, "Marque que você leu e aceita os termos de uso e a política de privacidade.");
        // o teste nasce sem começar: só vale quando a Twitch é conectada (plan_ends_at = agora bloqueia até lá)
        user = (
          await client.query(
            `INSERT INTO users (email, display_name, password_hash, plan_id, plan_started_at, plan_ends_at, terms_version, terms_accepted_at, country)
             VALUES ($1,$2,$3,'teste',NULL,$4,$5,$4,$6) RETURNING id, role, session_version`,
            [t.email, shown, passwordHash, c.now, TERMS_VERSION, country],
          )
        ).rows[0];
      }
      await client.query("UPDATE auth_tokens SET used_at = $2 WHERE token_hash = $1", [hashToken(token), c.now]);
      await client.query("COMMIT");
      return await signedIn(d, { userId: user.id, role: user.role, v: user.session_version });
    } catch (err) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  });
}

export function handlePasswordLogin(req: Request, d: EmailAuthDeps): Promise<Response> {
  return route(req, d, async (c) => {
    const email = cleanEmail(c.body.email);
    const password = c.body.password;
    if (!email || typeof password !== "string" || !password || password.length > 200) return json(401, { error: WRONG });
    if (!(await captchaOk(c, d))) return robot();
    // o teto só por e-mail é alto para um estranho não travar a conta alheia com facilidade
    const tries = await reserve(d.pool, [
      { key: `login:ei:${email}|${c.ip}`, max: 5, windowMs: 15 * MIN },
      { key: `login:ip:${c.ip}`, max: 20, windowMs: 15 * MIN },
      { key: `login:email:${email}`, max: 20, windowMs: 60 * MIN },
    ], c.now);
    if (!tries) return json(429, { error: "Muitas tentativas. Espere alguns minutos." });
    const user = (await d.pool.query("SELECT id, role, status, password_hash, session_version FROM users WHERE lower(email) = $1", [email])).rows[0];
    const ok = await verifyPassword(password, user?.password_hash ?? (await dummyHash()));
    if (!user?.password_hash || !ok) return json(401, { error: WRONG });
    await tries.release();
    if (user.status === "suspended") return json(403, { error: SUSPENDED });
    return signedIn(d, { userId: user.id, role: user.role, v: user.session_version });
  });
}
