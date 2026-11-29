export type WebConfig = {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  sessionSecret: string;
  encKey: string;
  adminTwitchIds: string[];
  /** Quem pode criar conta nova (logins em minúsculas; "*" = todos). Sem o campo, o cadastro é aberto. */
  invited?: string[];
  oauthBase?: string;
  apiBase?: string;
  secureCookies: boolean;
};

function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Variável de ambiente ${name} não definida (veja .env.example)`);
  return v;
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
    invited: (process.env.CONVIDADOS ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean), // vazio = cadastro fechado
    oauthBase: process.env.TWITCH_OAUTH_BASE || undefined,
    apiBase: process.env.TWITCH_API_BASE || undefined,
    secureCookies: process.env.NODE_ENV === "production",
  };
}
