/** As checagens que só o vigia faz (a tela Saúde roda dentro do site e não consegue vê-lo de fora). */
import { connect } from "node:tls";
import type { Pool } from "pg";
import type { HealthCheck } from "./health";

const DAY = 86_400_000;
/** O Caddy renova com 30 dias de folga: chegar a 14 é a renovação falhando. */
const CERT_WARN_DAYS = 14;
const STALL_MIN = 10;

export function certDaysLeft(host: string, timeoutMs = 10_000): Promise<number> {
  return new Promise((resolve, reject) => {
    const socket = connect({ host, port: 443, servername: host }, () => {
      const until = Date.parse(socket.getPeerCertificate().valid_to);
      socket.destroy();
      if (Number.isNaN(until)) reject(new Error("certificado sem validade"));
      else resolve(Math.floor((until - Date.now()) / DAY));
    });
    socket.setTimeout(timeoutMs, () => socket.destroy(new Error("sem resposta")));
    socket.once("error", reject);
  });
}

/** O site como as pessoas veem: o endereço público responde e o certificado está em dia. */
export async function publicSite(url: string, d: { fetchFn?: typeof fetch; certDays?: (host: string) => Promise<number> } = {}): Promise<HealthCheck[]> {
  const site: HealthCheck = { id: "site", label: "Site", state: "ok", detail: "O endereço público responde." };
  try {
    const res = await (d.fetchFn ?? fetch)(url, { redirect: "manual", signal: AbortSignal.timeout(15_000) });
    if (res.status >= 500) Object.assign(site, { state: "down", detail: `O endereço público respondeu com erro ${res.status}.` });
  } catch (err) {
    console.error(`vigia site: ${(err as Error).message}`);
    Object.assign(site, { state: "down", detail: "O endereço público não respondeu." });
  }
  const u = new URL(url);
  if (u.protocol !== "https:") return [site];
  const days = await (d.certDays ?? certDaysLeft)(u.hostname).catch(() => null);
  if (days === null) return [site]; // sem conexão o item do site já reclama
  const cert: HealthCheck =
    days < CERT_WARN_DAYS
      ? { id: "cert", label: "Certificado do site", state: "warn", detail: `Vence em ${days} dias: a renovação automática não está funcionando.` }
      : { id: "cert", label: "Certificado do site", state: "ok", detail: `Vale por mais ${days} dias.` };
  return [site, cert];
}

/** Monitor marcado como gravando cujo processo parou de dar sinal. */
export async function stalledRecordings(pool: Pool, now: Date): Promise<HealthCheck> {
  const r = await pool.query("SELECT count(*)::int AS n FROM monitors WHERE status = 'running' AND last_heartbeat_at < $1", [new Date(now.getTime() - STALL_MIN * 60_000)]);
  const n = r.rows[0].n as number;
  const base = { id: "recording", label: "Gravações em andamento" };
  if (!n) return { ...base, state: "ok", detail: "Todas dando sinal." };
  return { ...base, state: "down", detail: `${n} ${n === 1 ? "live marcada como gravando sem sinal" : "lives marcadas como gravando sem sinal"} há mais de ${STALL_MIN} minutos.` };
}
