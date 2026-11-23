import { createHelix, makeUserTokenProvider } from "@alx/twitch";
import { startMonitor } from "@alx/worker/monitor/start";
import { configFromEnv } from "./config";
import { getPool } from "./db";

/** Liga startMonitor ao banco e à Twitch usando o token do próprio usuário. */
export function startForUser() {
  const cfg = configFromEnv();
  const pool = getPool();
  return (userId: string, link: string) => {
    const getToken = makeUserTokenProvider({
      pool, userId, encKey: cfg.encKey, clientId: cfg.clientId, clientSecret: cfg.clientSecret, oauthBase: cfg.oauthBase,
    });
    const helix = createHelix({ clientId: cfg.clientId, getToken, baseUrl: cfg.apiBase });
    return startMonitor({ pool, helix, captureModeBEnabled: process.env.CAPTURE_MODE_B_ENABLED === "true" }, userId, link);
  };
}