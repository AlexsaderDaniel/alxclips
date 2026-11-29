export type EmailConfig = { siteKey: string; secretKey: string; from: string; resendKey?: string };

export type WebConfig = {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  sessionSecret: string;
  encKey: string;
  adminTwitchIds: string[];
  /** Cadastro por e-mail. Nulo ou ausente = desligado (produção sem as quatro chaves). */
  email?: EmailConfig | null;
  oauthBase?: string;
  apiBase?: string;
  secureCookies: boolean;
};

function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Variável de ambiente ${name} não definida (veja .env.example)`);
  return v;
}

/** Fora da produção valem as chaves de teste que a Cloudflare publica, e sem Resend o link sai no terminal. */
export function emailFromEnv(): EmailConfig | null {
  const e = process.env;
  const dev = e.NODE_ENV !== "production";
  const siteKey = e.TURNSTILE_SITE_KEY || (dev ? "1x00000000000000000000AA" : "");
  const secretKey = e.TURNSTILE_SECRET_KEY || (dev ? "1x0000000000000000000000000000000AA" : "");
  const from = e.MAIL_FROM || (dev ? "ALXclips <nao-responda@localhost>" : "");
  const resendKey = e.RESEND_API_KEY || undefined;
  return siteKey && secretKey && from && (resendKey || dev) ? { siteKey, secretKey, from, resendKey } : null;
}

export function configFromEnv(): WebConfig {
  const sessionSecret = need("SESSION_SECRET");
  if (sessionSecret.length < 32) throw new Error("SESSION_SECRET precisa ter pelo menos 32 caracteres");
  return {
    clientId: need("TWITCH_CLIENT_ID"),
    clientSecret: need("TWITCH_CLIENT_SECRET"),
    redirectUri: process.env.WEB_REDIRECT_URI ?? "http://localhost:3000/api/auth/callback",
    sessionSecret,
    encKey: need("TOKEN_ENC_KEY"),
    adminTwitchIds: (process.env.ADMIN_TWITCH_IDS ?? "").split(",").map((s) => s.trim()).filter(Boolean),
    email: emailFromEnv(),
    oauthBase: process.env.TWITCH_OAUTH_BASE || undefined,
    apiBase: process.env.TWITCH_API_BASE || undefined,
    secureCookies: process.env.NODE_ENV === "production",
  };
}
